import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  ActiveCall,
  ActiveStream,
  AppStateSnapshot,
  Attachment,
  AuditLogEntry,
  ClientEvent,
  DirectMessageChannel,
  GroupActivityEntry,
  Message,
  Server,
  ServerEvent,
  UserProfile,
  VoiceParticipant,
} from './src/shared/types.ts';
import {
  ALL_PERMISSIONS,
  DEFAULT_MEMBER_PERMISSIONS,
  canViewChannel,
  getMemberPermissions,
} from './src/shared/permissions.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'voxcord-store.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface PersistedState {
  users: Record<string, UserProfile>;
  servers: Server[];
  dms: DirectMessageChannel[];
  messages: Record<string, Message[]>;
  friends: Record<string, string[]>;
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function buildEmptyState(): PersistedState {
  return {
    users: {},
    servers: [],
    dms: [],
    messages: {},
    friends: {},
  };
}

function loadState(): PersistedState {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && parsed.users && Array.isArray(parsed.servers)) {
        return {
          users: parsed.users,
          servers: parsed.servers,
          dms: Array.isArray(parsed.dms) ? parsed.dms : [],
          messages: parsed.messages || {},
          friends: parsed.friends || {},
        };
      }
    }
  } catch (err) {
    console.error('Failed to read store, starting clean:', err);
  }
  const empty = buildEmptyState();
  fs.writeFileSync(STORE_PATH, JSON.stringify(empty, null, 2), 'utf-8');
  return empty;
}

const state: PersistedState = loadState();
const voiceStates: Record<string, VoiceParticipant> = {};
const activeCalls: Record<string, ActiveCall> = {};
const activeStreams: Record<string, ActiveStream> = {};
const clientUsers = new Map<WebSocket, string>(); // ws -> active userId ('' if uninitialized)

let saveTimer: NodeJS.Timeout | null = null;
function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist store:', err);
    }
  }, 200);
}

function getOnlineUserIds(): string[] {
  const active = new Set<string>();
  for (const uid of clientUsers.values()) {
    if (!uid) continue;
    const u = state.users[uid];
    if (u && u.status !== 'invisible') {
      active.add(uid);
    }
  }
  return Array.from(active);
}

function buildServerForUser(server: Server, userId: string): Server {
  const visibleChannels = server.channels.filter((c) => canViewChannel(server, c, userId));
  if (visibleChannels.length === server.channels.length) return server;
  return { ...server, channels: visibleChannels };
}

function getHiddenChannelIdsForUser(userId: string): Set<string> {
  const hidden = new Set<string>();
  for (const srv of state.servers) {
    for (const ch of srv.channels) {
      if (ch.hidden && !canViewChannel(srv, ch, userId)) {
        hidden.add(ch.id);
      }
    }
  }
  return hidden;
}

function filterVoiceStatesForUser(userId: string): Record<string, VoiceParticipant> {
  const hidden = getHiddenChannelIdsForUser(userId);
  if (hidden.size === 0) return voiceStates;
  const filtered: Record<string, VoiceParticipant> = {};
  for (const [uid, vs] of Object.entries(voiceStates)) {
    if (!hidden.has(vs.channelId)) {
      filtered[uid] = vs;
    }
  }
  return filtered;
}

function filterStreamsForUser(userId: string): Record<string, ActiveStream> {
  const hidden = getHiddenChannelIdsForUser(userId);
  if (hidden.size === 0) return activeStreams;
  const filtered: Record<string, ActiveStream> = {};
  for (const [key, st] of Object.entries(activeStreams)) {
    if (!hidden.has(st.channelId)) {
      filtered[key] = st;
    }
  }
  return filtered;
}

function getSnapshotForUser(userId: string): AppStateSnapshot {
  const hidden = getHiddenChannelIdsForUser(userId);
  const filteredServers = state.servers.map((s) => buildServerForUser(s, userId));
  let filteredMessages: Record<string, Message[]> = state.messages;
  if (hidden.size > 0) {
    filteredMessages = {};
    for (const [cid, list] of Object.entries(state.messages)) {
      if (!hidden.has(cid)) {
        filteredMessages[cid] = list;
      }
    }
  }
  return {
    users: state.users,
    servers: filteredServers,
    dms: state.dms,
    messages: filteredMessages,
    voiceStates: filterVoiceStatesForUser(userId),
    activeCalls,
    activeStreams: filterStreamsForUser(userId),
    onlineUserIds: getOnlineUserIds(),
    friends: state.friends,
  };
}

function broadcastVoiceStates() {
  for (const [sock, uid] of clientUsers.entries()) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(encodeBinary({ type: 'voice:updated', voiceStates: filterVoiceStatesForUser(uid) }), {
        binary: true,
      });
    }
  }
}

function broadcastStreams() {
  for (const [sock, uid] of clientUsers.entries()) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(encodeBinary({ type: 'streams:updated', activeStreams: filterStreamsForUser(uid) }), {
        binary: true,
      });
    }
  }
}

function broadcastServer(server: Server) {
  for (const [sock, uid] of clientUsers.entries()) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(
        encodeBinary({ type: 'server:upserted', server: buildServerForUser(server, uid) }),
        { binary: true }
      );
    }
  }
}

function broadcastVisibilityChange(server: Server, prevVisibleByUser: Map<string, Set<string>>) {
  for (const [sock, uid] of clientUsers.entries()) {
    if (sock.readyState !== WebSocket.OPEN) continue;
    const prevSet = prevVisibleByUser.get(uid);
    const nextVisible = server.channels.filter((c) => canViewChannel(server, c, uid));
    const gainedAccess =
      !!prevSet && nextVisible.some((ch) => !prevSet.has(ch.id));
    if (gainedAccess) {
      // Send fresh personalized snapshot so newly-visible hidden channel messages load immediately
      sock.send(encodeBinary({ type: 'state:init', state: getSnapshotForUser(uid), youId: uid }), {
        binary: true,
      });
    } else {
      sock.send(
        encodeBinary({ type: 'server:upserted', server: buildServerForUser(server, uid) }),
        { binary: true }
      );
    }
  }
  broadcastVoiceStates();
  broadcastStreams();
}

function captureVisibleChannelsByUser(server: Server): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const uid of clientUsers.values()) {
    if (map.has(uid)) continue;
    map.set(
      uid,
      new Set(server.channels.filter((c) => canViewChannel(server, c, uid)).map((c) => c.id))
    );
  }
  return map;
}

function pruneUnauthorizedOccupants(server: Server): { voiceChanged: boolean; streamChanged: boolean } {
  let voiceChanged = false;
  let streamChanged = false;
  const channelMap = new Map(server.channels.map((c) => [c.id, c]));

  for (const [uid, vs] of Object.entries(voiceStates)) {
    const ch = channelMap.get(vs.channelId);
    if (ch && !canViewChannel(server, ch, uid)) {
      delete voiceStates[uid];
      voiceChanged = true;
    }
  }

  for (const [key, st] of Object.entries(activeStreams)) {
    const ch = channelMap.get(st.channelId);
    if (!ch) continue;
    if (!canViewChannel(server, ch, st.userId)) {
      delete activeStreams[key];
      streamChanged = true;
      continue;
    }
    const nextViewers = st.viewerIds.filter((vid) => canViewChannel(server, ch, vid));
    if (nextViewers.length !== st.viewerIds.length) {
      st.viewerIds = nextViewers;
      streamChanged = true;
    }
  }

  return { voiceChanged, streamChanged };
}

function broadcastToChannel(channelId: string, event: ServerEvent) {
  const srv = state.servers.find((s) => s.channels.some((c) => c.id === channelId));
  const ch = srv?.channels.find((c) => c.id === channelId);
  if (!srv || !ch || !ch.hidden) {
    broadcast(event);
    return;
  }
  const payload = encodeBinary(event);
  for (const [sock, uid] of clientUsers.entries()) {
    if (sock.readyState === WebSocket.OPEN && canViewChannel(srv, ch, uid)) {
      sock.send(payload, { binary: true });
    }
  }
}

function removeUserFromCall(dmId: string, userId: string): boolean {
  const call = activeCalls[dmId];
  if (!call) return false;
  const next = call.participantIds.filter((id) => id !== userId);
  if (next.length === call.participantIds.length) return false;
  if (next.length === 0) {
    delete activeCalls[dmId];
  } else {
    call.participantIds = next;
  }
  return true;
}

function removeUserFromAllStreams(userId: string) {
  let changed = false;
  for (const [key, stream] of Object.entries(activeStreams)) {
    if (stream.userId === userId) {
      delete activeStreams[key];
      changed = true;
    } else if (stream.viewerIds.includes(userId)) {
      stream.viewerIds = stream.viewerIds.filter((id) => id !== userId);
      changed = true;
    }
  }
  if (voiceStates[userId]?.streaming) {
    voiceStates[userId].streaming = false;
    broadcastVoiceStates();
  }
  if (changed) {
    broadcastStreams();
  }
}

function removeUserFromAllCalls(userId: string) {
  let changed = false;
  for (const dmId of Object.keys(activeCalls)) {
    if (removeUserFromCall(dmId, userId)) {
      changed = true;
    }
  }
  if (changed) {
    broadcast({ type: 'calls:updated', activeCalls });
  }
}

function encodeBinary(event: ServerEvent): Buffer {
  return Buffer.from(JSON.stringify(event), 'utf-8');
}

function sendToUser(userId: string, event: ServerEvent) {
  const payload = encodeBinary(event);
  for (const [sock, uid] of clientUsers.entries()) {
    if (uid === userId && sock.readyState === WebSocket.OPEN) {
      sock.send(payload, { binary: true });
    }
  }
}

function send(ws: WebSocket, event: ServerEvent) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(encodeBinary(event), { binary: true });
  }
}

function broadcast(event: ServerEvent) {
  const payload = encodeBinary(event);
  for (const ws of clientUsers.keys()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload, { binary: true });
    }
  }
}

function resolveUser(usernameOrId: string): UserProfile | undefined {
  const query = usernameOrId.trim().toLowerCase();
  if (!query) return undefined;
  return Object.values(state.users).find(
    (u) => u.id.toLowerCase() === query || u.username.toLowerCase() === query
  );
}

const MAX_AUDIT_LOGS = 100;
const MAX_GROUP_LOGS = 50;

function appendAuditLog(
  server: Server,
  action: AuditLogEntry['action'],
  actorId: string,
  target: string,
  details: string
) {
  if (!Array.isArray(server.auditLogs)) server.auditLogs = [];
  server.auditLogs.unshift({
    id: makeId('log'),
    action,
    actorId,
    target: target.slice(0, 80),
    details: details.slice(0, 160),
    createdAt: new Date().toISOString(),
  });
  if (server.auditLogs.length > MAX_AUDIT_LOGS) {
    server.auditLogs.length = MAX_AUDIT_LOGS;
  }
}

function appendGroupActivity(
  dm: DirectMessageChannel,
  action: GroupActivityEntry['action'],
  actorId: string,
  target: string
) {
  if (!Array.isArray(dm.activityLogs)) dm.activityLogs = [];
  dm.activityLogs.unshift({
    id: makeId('glog'),
    action,
    actorId,
    target: target.slice(0, 64),
    createdAt: new Date().toISOString(),
  });
  if (dm.activityLogs.length > MAX_GROUP_LOGS) {
    dm.activityLogs.length = MAX_GROUP_LOGS;
  }
}

function handleClientEvent(ws: WebSocket, event: ClientEvent) {
  const actorId = clientUsers.get(ws) || '';
  switch (event.type) {
    case 'auth:identify': {
      const uid = event.userId && state.users[event.userId] ? event.userId : '';
      clientUsers.set(ws, uid);
      send(ws, { type: 'state:init', state: getSnapshotForUser(uid), youId: uid });
      broadcast({ type: 'presence:update', onlineUserIds: getOnlineUserIds() });
      return;
    }

    case 'profile:create': {
      const cleanName = event.username.trim().slice(0, 32);
      if (!cleanName) return;
      const palette = ['#5865f2', '#e67e22', '#23a55a', '#3498db', '#e91e63', '#1abc9c'];
      const newUser: UserProfile = {
        id: makeId('u'),
        username: cleanName,
        avatarColor: event.avatarColor || palette[Math.floor(Math.random() * palette.length)],
        status: 'online',
        customStatus: '',
        bio: '',
        createdAt: new Date().toISOString(),
      };
      state.users[newUser.id] = newUser;
      state.friends[newUser.id] = [];
      clientUsers.set(ws, newUser.id);
      scheduleSave();
      broadcast({ type: 'user:upserted', user: newUser });
      send(ws, { type: 'state:init', state: getSnapshotForUser(newUser.id), youId: newUser.id });
      broadcast({ type: 'presence:update', onlineUserIds: getOnlineUserIds() });
      return;
    }

    case 'profile:update': {
      const user = state.users[event.userId];
      if (!user) return;
      if (event.patch.username !== undefined) {
        user.username = event.patch.username.trim().slice(0, 32) || user.username;
      }
      if (event.patch.avatarUrl !== undefined) user.avatarUrl = event.patch.avatarUrl;
      if (event.patch.avatarColor !== undefined) user.avatarColor = event.patch.avatarColor;
      if (event.patch.status !== undefined) user.status = event.patch.status;
      if (event.patch.customStatus !== undefined) user.customStatus = event.patch.customStatus.slice(0, 80);
      if (event.patch.bio !== undefined) user.bio = event.patch.bio.slice(0, 240);
      scheduleSave();
      broadcast({ type: 'user:upserted', user });
      broadcast({ type: 'presence:update', onlineUserIds: getOnlineUserIds() });
      return;
    }

    case 'server:create': {
      const cleanName = event.name.trim().slice(0, 48);
      if (!cleanName || !state.users[event.ownerId]) return;
      const slug = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 12);
      const id = `${slug || 'srv'}-${crypto.randomBytes(2).toString('hex')}`;
      const initials = cleanName
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('');
      const catTextId = makeId('cat');
      const catVoiceId = makeId('cat');
      const roleId = makeId('r');
      const chGenId = makeId('ch');
      const chVoiceId = makeId('ch');
      const server: Server = {
        id,
        name: cleanName,
        description: '',
        iconColor: event.iconColor || '#5865f2',
        initials: initials || 'SV',
        announcement: '',
        inviteCode: crypto.randomBytes(3).toString('hex').toUpperCase(),
        ownerId: event.ownerId,
        members: [{ userId: event.ownerId, roleIds: [roleId], joinedAt: new Date().toISOString() }],
        roles: [
          {
            id: roleId,
            serverId: id,
            name: 'Admin',
            color: '#f0b232',
            position: 1,
            hoist: true,
            permissions: { ...ALL_PERMISSIONS },
          },
        ],
        auditLogs: [],
        categories: [
          { id: catTextId, serverId: id, name: 'Text Channels', position: 1 },
          { id: catVoiceId, serverId: id, name: 'Voice & Stage', position: 2 },
        ],
        channels: [
          {
            id: chGenId,
            serverId: id,
            categoryId: catTextId,
            name: 'general',
            type: 'text',
            topic: '',
            position: 1,
          },
          {
            id: chVoiceId,
            serverId: id,
            categoryId: catVoiceId,
            name: 'General',
            type: 'voice',
            topic: '',
            position: 2,
          },
        ],
      };
      state.servers.push(server);
      state.messages[chGenId] = [];
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'server:join': {
      const targetId = event.serverId
        .trim()
        .replace(/^voxcord:\/\/join\//i, '')
        .replace(/^https?:\/\/[^/]+\/join\//i, '');
      const server = state.servers.find(
        (s) =>
          s.id.toLowerCase() === targetId.toLowerCase() ||
          (s.inviteCode && s.inviteCode.toLowerCase() === targetId.toLowerCase())
      );
      if (!server) {
        send(ws, { type: 'server:error', message: `No server found for "${targetId}".` });
        return;
      }
      if (!server.members.some((m) => m.userId === event.userId)) {
        server.members.push({ userId: event.userId, roleIds: [], joinedAt: new Date().toISOString() });
        const joiner = state.users[event.userId]?.username || event.userId;
        appendAuditLog(server, 'member:join', event.userId, joiner, 'Joined the server');
        scheduleSave();
      }
      broadcastServer(server);
      return;
    }

    case 'server:update': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_server) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Server permission.' });
        return;
      }
      const changed: string[] = [];
      if (event.patch.name !== undefined) {
        const clean = event.patch.name.trim().slice(0, 48);
        if (clean && clean !== server.name) {
          server.name = clean;
          changed.push(`name → ${clean}`);
          server.initials =
            clean
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() || '')
              .join('') || server.initials;
        }
      }
      if (event.patch.description !== undefined) {
        server.description = event.patch.description.trim().slice(0, 240);
        changed.push('description');
      }
      if (event.patch.iconColor !== undefined) {
        server.iconColor = event.patch.iconColor;
        changed.push('icon color');
      }
      if (event.patch.iconUrl !== undefined) {
        server.iconUrl = event.patch.iconUrl.trim() || undefined;
        changed.push('icon');
      }
      if (event.patch.initials !== undefined) server.initials = event.patch.initials.slice(0, 3);
      if (event.patch.announcement !== undefined) {
        server.announcement = event.patch.announcement.trim().slice(0, 280);
        changed.push('announcement');
      }
      if (event.patch.inviteCode !== undefined) server.inviteCode = event.patch.inviteCode.trim().slice(0, 16);
      if (changed.length > 0) {
        appendAuditLog(server, 'server:update', actorId || server.ownerId, server.name, `Updated ${changed.join(', ')}`);
      }
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'invite:regenerate': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_invites) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Invites permission.' });
        return;
      }
      server.inviteCode = crypto.randomBytes(3).toString('hex').toUpperCase();
      appendAuditLog(server, 'invite:regenerate', actorId || server.ownerId, server.inviteCode, 'Rotated invite code');
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'server:leave': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      server.members = server.members.filter((m) => m.userId !== event.userId);
      const chIds = new Set(server.channels.map((c) => c.id));
      if (voiceStates[event.userId] && chIds.has(voiceStates[event.userId].channelId)) {
        removeUserFromAllStreams(event.userId);
        delete voiceStates[event.userId];
        broadcastVoiceStates();
      }
      if (server.members.length === 0) {
        for (const ch of server.channels) delete state.messages[ch.id];
        state.servers = state.servers.filter((s) => s.id !== server.id);
        scheduleSave();
        broadcast({ type: 'server:deleted', serverId: server.id });
      } else {
        if (server.ownerId === event.userId) {
          server.ownerId = server.members[0].userId;
        }
        const leaver = state.users[event.userId]?.username || event.userId;
        appendAuditLog(server, 'member:leave', event.userId, leaver, 'Left the server');
        scheduleSave();
        broadcastServer(server);
      }
      return;
    }

    case 'server:delete': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_server) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Server permission.' });
        return;
      }
      const chIds = new Set(server.channels.map((c) => c.id));
      let voiceChanged = false;
      let streamChanged = false;
      for (const [uid, vs] of Object.entries(voiceStates)) {
        if (chIds.has(vs.channelId)) {
          delete voiceStates[uid];
          voiceChanged = true;
        }
      }
      for (const [key, st] of Object.entries(activeStreams)) {
        if (chIds.has(st.channelId)) {
          delete activeStreams[key];
          streamChanged = true;
        }
      }
      for (const ch of server.channels) {
        delete state.messages[ch.id];
      }
      state.servers = state.servers.filter((s) => s.id !== server.id);
      scheduleSave();
      if (voiceChanged) broadcastVoiceStates();
      if (streamChanged) broadcastStreams();
      broadcast({ type: 'server:deleted', serverId: server.id });
      return;
    }

    case 'category:create': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_categories) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Categories permission.' });
        return;
      }
      const clean = event.name.trim().slice(0, 36);
      if (!clean) return;
      server.categories.push({
        id: makeId('cat'),
        serverId: server.id,
        name: clean,
        parentId: event.parentId || undefined,
        position: server.categories.length + 1,
      });
      appendAuditLog(server, 'category:create', actorId || server.ownerId, clean, 'Created category');
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'category:update': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_categories) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Categories permission.' });
        return;
      }
      const cat = server.categories.find((c) => c.id === event.categoryId);
      if (!cat) return;
      if (event.patch.name !== undefined) {
        const clean = event.patch.name.trim().slice(0, 36);
        if (clean) cat.name = clean;
      }
      if (event.patch.parentId !== undefined) {
        cat.parentId = event.patch.parentId === cat.id ? undefined : event.patch.parentId || undefined;
      }
      if (event.patch.position !== undefined) cat.position = event.patch.position;
      appendAuditLog(server, 'category:update', actorId || server.ownerId, cat.name, 'Updated category');
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'category:delete': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_categories) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Categories permission.' });
        return;
      }
      const deletedCat = server.categories.find((c) => c.id === event.categoryId);
      for (const c of server.categories) {
        if (c.parentId === event.categoryId) c.parentId = undefined;
      }
      server.categories = server.categories.filter((c) => c.id !== event.categoryId);
      const removedChannels = server.channels.filter((c) => c.categoryId === event.categoryId);
      const fallbackCat = server.categories[0];
      if (fallbackCat) {
        for (const ch of removedChannels) ch.categoryId = fallbackCat.id;
      } else {
        for (const ch of removedChannels) delete state.messages[ch.id];
        server.channels = server.channels.filter((c) => c.categoryId !== event.categoryId);
      }
      if (deletedCat) {
        appendAuditLog(server, 'category:delete', actorId || server.ownerId, deletedCat.name, 'Deleted category');
      }
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'channel:create': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_channels) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Channels permission.' });
        return;
      }
      const clean =
        event.channelType === 'text'
          ? event.name.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').slice(0, 36)
          : event.name.trim().slice(0, 36);
      if (!clean) return;
      const catCount = server.channels.filter((c) => c.categoryId === event.categoryId).length;
      const allowedRoleIds = Array.isArray(event.allowedRoleIds)
        ? event.allowedRoleIds.filter((rid) => server.roles.some((r) => r.id === rid))
        : [];
      const allowedMemberIds = Array.isArray(event.allowedMemberIds)
        ? event.allowedMemberIds.filter((uid) => server.members.some((m) => m.userId === uid))
        : [];
      const ch = {
        id: makeId('ch'),
        serverId: server.id,
        categoryId: event.categoryId,
        name: clean,
        type: event.channelType,
        topic: event.topic?.trim().slice(0, 120) || '',
        position: catCount + 1,
        hidden: Boolean(event.hidden),
        allowedRoleIds,
        allowedMemberIds,
      };
      server.channels.push(ch);
      if (event.channelType === 'text') {
        state.messages[ch.id] = [];
      }
      const hiddenDetail = ch.hidden
        ? `Created hidden ${ch.type} channel (${allowedRoleIds.length} role(s), ${allowedMemberIds.length} member(s))`
        : `Created ${ch.type} channel`;
      appendAuditLog(server, 'channel:create', actorId || server.ownerId, ch.name, hiddenDetail);
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'channel:update': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_channels) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Channels permission.' });
        return;
      }
      const ch = server.channels.find((c) => c.id === event.channelId);
      if (!ch) return;
      const prevVisibleByUser = captureVisibleChannelsByUser(server);
      const changes: string[] = [];
      if (event.patch.name !== undefined) {
        const clean =
          ch.type === 'text'
            ? event.patch.name.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-').slice(0, 36)
            : event.patch.name.trim().slice(0, 36);
        if (clean && clean !== ch.name) {
          ch.name = clean;
          changes.push(`name → ${clean}`);
        }
      }
      if (event.patch.topic !== undefined) {
        ch.topic = event.patch.topic.trim().slice(0, 120);
        changes.push('topic');
      }
      if (event.patch.categoryId !== undefined && event.patch.categoryId !== ch.categoryId) {
        ch.categoryId = event.patch.categoryId;
        changes.push('category');
      }
      if (event.patch.position !== undefined) ch.position = event.patch.position;
      let visibilityTouched = false;
      if (event.patch.hidden !== undefined && Boolean(event.patch.hidden) !== Boolean(ch.hidden)) {
        ch.hidden = Boolean(event.patch.hidden);
        visibilityTouched = true;
        changes.push(ch.hidden ? 'hidden → ON' : 'hidden → OFF');
      }
      if (event.patch.allowedRoleIds !== undefined) {
        const validRoles = event.patch.allowedRoleIds.filter((rid) =>
          server.roles.some((r) => r.id === rid)
        );
        ch.allowedRoleIds = Array.from(new Set(validRoles));
        visibilityTouched = true;
        changes.push(`allowed roles (${ch.allowedRoleIds.length})`);
      }
      if (event.patch.allowedMemberIds !== undefined) {
        const validMembers = event.patch.allowedMemberIds.filter((uid) =>
          server.members.some((m) => m.userId === uid)
        );
        ch.allowedMemberIds = Array.from(new Set(validMembers));
        visibilityTouched = true;
        changes.push(`allowed members (${ch.allowedMemberIds.length})`);
      }
      if (visibilityTouched) {
        pruneUnauthorizedOccupants(server);
      }
      appendAuditLog(
        server,
        'channel:update',
        actorId || server.ownerId,
        ch.name,
        changes.length > 0 ? `Updated ${changes.join(', ')}` : 'Updated channel'
      );
      scheduleSave();
      if (visibilityTouched) {
        broadcastVisibilityChange(server, prevVisibleByUser);
      } else {
        broadcastServer(server);
      }
      return;
    }

    case 'channel:reorder': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).reorder_channels) {
        send(ws, { type: 'server:error', message: 'Your role does not have Reorder Channels permission.' });
        return;
      }
      event.orderedChannelIds.forEach((cid, index) => {
        const ch = server.channels.find((c) => c.id === cid && c.categoryId === event.categoryId);
        if (ch) ch.position = index + 1;
      });
      server.channels.sort((a, b) => a.position - b.position);
      const catName = server.categories.find((c) => c.id === event.categoryId)?.name || 'Category';
      appendAuditLog(server, 'channel:reorder', actorId || server.ownerId, catName, 'Reordered channels');
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'channel:delete': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_channels) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Channels permission.' });
        return;
      }
      const deletedCh = server.channels.find((c) => c.id === event.channelId);
      server.channels = server.channels.filter((c) => c.id !== event.channelId);
      delete state.messages[event.channelId];
      let voiceChanged = false;
      let streamChanged = false;
      for (const [uid, vs] of Object.entries(voiceStates)) {
        if (vs.channelId === event.channelId) {
          delete voiceStates[uid];
          voiceChanged = true;
        }
      }
      for (const [key, st] of Object.entries(activeStreams)) {
        if (st.channelId === event.channelId) {
          delete activeStreams[key];
          streamChanged = true;
        }
      }
      if (deletedCh) {
        appendAuditLog(server, 'channel:delete', actorId || server.ownerId, deletedCh.name, `Deleted ${deletedCh.type} channel`);
      }
      scheduleSave();
      if (voiceChanged) broadcastVoiceStates();
      if (streamChanged) broadcastStreams();
      broadcastServer(server);
      return;
    }

    case 'role:create': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_roles) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Roles permission.' });
        return;
      }
      const clean = event.name.trim().slice(0, 32);
      if (!clean) return;
      server.roles.push({
        id: makeId('r'),
        serverId: server.id,
        name: clean,
        color: event.color || '#99aab5',
        position: server.roles.length + 1,
        hoist: event.hoist !== false,
        permissions: event.permissions ? { ...event.permissions } : { ...DEFAULT_MEMBER_PERMISSIONS },
      });
      appendAuditLog(server, 'role:create', actorId || server.ownerId, clean, 'Created role');
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'role:update': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_roles) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Roles permission.' });
        return;
      }
      const role = server.roles.find((r) => r.id === event.roleId);
      if (!role) return;
      const prevVisibleByUser = captureVisibleChannelsByUser(server);
      role.name = event.name.trim().slice(0, 32) || role.name;
      role.color = event.color || role.color;
      if (event.hoist !== undefined) role.hoist = event.hoist;
      if (event.permissions !== undefined) role.permissions = { ...event.permissions };
      pruneUnauthorizedOccupants(server);
      appendAuditLog(server, 'role:update', actorId || server.ownerId, role.name, 'Updated role settings & permissions');
      scheduleSave();
      broadcastVisibilityChange(server, prevVisibleByUser);
      return;
    }

    case 'role:delete': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).manage_roles) {
        send(ws, { type: 'server:error', message: 'Your role does not have Manage Roles permission.' });
        return;
      }
      const prevVisibleByUser = captureVisibleChannelsByUser(server);
      const deletedRole = server.roles.find((r) => r.id === event.roleId);
      server.roles = server.roles.filter((r) => r.id !== event.roleId);
      for (const m of server.members) {
        m.roleIds = m.roleIds.filter((rid) => rid !== event.roleId);
      }
      for (const ch of server.channels) {
        if (ch.allowedRoleIds?.includes(event.roleId)) {
          ch.allowedRoleIds = ch.allowedRoleIds.filter((rid) => rid !== event.roleId);
        }
      }
      pruneUnauthorizedOccupants(server);
      if (deletedRole) {
        appendAuditLog(server, 'role:delete', actorId || server.ownerId, deletedRole.name, 'Deleted role');
      }
      scheduleSave();
      broadcastVisibilityChange(server, prevVisibleByUser);
      return;
    }

    case 'member:setRoles': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).assign_roles) {
        send(ws, { type: 'server:error', message: 'Your role does not have Assign Roles permission.' });
        return;
      }
      const member = server.members.find((m) => m.userId === event.userId);
      if (!member) return;
      const prevVisibleByUser = captureVisibleChannelsByUser(server);
      member.roleIds = event.roleIds.filter((rid) => server.roles.some((r) => r.id === rid));
      pruneUnauthorizedOccupants(server);
      const targetName = state.users[event.userId]?.username || event.userId;
      const roleNames = member.roleIds
        .map((rid) => server.roles.find((r) => r.id === rid)?.name)
        .filter(Boolean)
        .join(', ');
      appendAuditLog(server, 'member:setRoles', actorId || server.ownerId, targetName, roleNames || 'Cleared roles');
      scheduleSave();
      broadcastVisibilityChange(server, prevVisibleByUser);
      return;
    }

    case 'member:kick': {
      const server = state.servers.find((s) => s.id === event.serverId);
      if (!server) return;
      if (actorId && !getMemberPermissions(server, actorId).kick_members) {
        send(ws, { type: 'server:error', message: 'Your role does not have Kick Members permission.' });
        return;
      }
      const targetName = state.users[event.userId]?.username || event.userId;
      server.members = server.members.filter((m) => m.userId !== event.userId);
      const chIds = new Set(server.channels.map((c) => c.id));
      if (voiceStates[event.userId] && chIds.has(voiceStates[event.userId].channelId)) {
        removeUserFromAllStreams(event.userId);
        delete voiceStates[event.userId];
        broadcastVoiceStates();
      }
      for (const ch of server.channels) {
        if (ch.allowedMemberIds?.includes(event.userId)) {
          ch.allowedMemberIds = ch.allowedMemberIds.filter((uid) => uid !== event.userId);
        }
      }
      appendAuditLog(server, 'member:kick', actorId || server.ownerId, targetName, 'Removed from server');
      scheduleSave();
      broadcastServer(server);
      return;
    }

    case 'message:send': {
      const hasContent = event.content.trim().length > 0;
      const hasAttachments = Array.isArray(event.attachments) && event.attachments.length > 0;
      if (!hasContent && !hasAttachments) return;
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === event.channelId));
      const targetCh = srv?.channels.find((c) => c.id === event.channelId);
      if (srv && targetCh && actorId && !canViewChannel(srv, targetCh, actorId)) {
        send(ws, { type: 'server:error', message: 'You do not have access to this hidden channel.' });
        return;
      }
      if (srv && actorId) {
        const perms = getMemberPermissions(srv, actorId);
        if (!perms.send_messages) {
          send(ws, { type: 'server:error', message: 'Your role does not have Send Messages permission.' });
          return;
        }
        const hasAudioNote = (event.attachments || []).some((a) => a.mimeType.startsWith('audio/'));
        const hasOtherMedia = (event.attachments || []).some((a) => !a.mimeType.startsWith('audio/'));
        if (hasAudioNote && !perms.send_voice_messages) {
          send(ws, { type: 'server:error', message: 'Your role does not have Send Voice Messages permission.' });
          return;
        }
        if (hasOtherMedia && !perms.attach_media) {
          send(ws, { type: 'server:error', message: 'Your role does not have Attach Media permission.' });
          return;
        }
      }
      let finalContent = event.content.trimEnd();
      if (srv && actorId && /@everyone\b/i.test(finalContent) && !getMemberPermissions(srv, actorId).mention_everyone) {
        finalContent = finalContent.replace(/@everyone\b/gi, '@ everyone');
      }
      if (!state.messages[event.channelId]) {
        state.messages[event.channelId] = [];
      }
      if (state.messages[event.channelId].some((m) => m.id === event.id)) {
        return;
      }
      const msg: Message = {
        id: event.id,
        channelId: event.channelId,
        authorId: event.authorId,
        content: finalContent,
        replyToId: event.replyToId,
        attachments: (event.attachments || []).slice(0, 4),
        reactions: [],
        pinned: false,
        edited: false,
        createdAt: new Date().toISOString(),
      };
      state.messages[event.channelId].push(msg);
      scheduleSave();
      broadcastToChannel(event.channelId, { type: 'message:created', message: msg });
      return;
    }

    case 'message:edit': {
      const list = state.messages[event.channelId];
      if (!list) return;
      const msg = list.find((m) => m.id === event.messageId);
      if (!msg) return;
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === event.channelId));
      const targetCh = srv?.channels.find((c) => c.id === event.channelId);
      if (srv && targetCh && actorId && !canViewChannel(srv, targetCh, actorId)) {
        send(ws, { type: 'server:error', message: 'You do not have access to this hidden channel.' });
        return;
      }
      if (actorId && actorId !== msg.authorId) {
        if (!srv || !getMemberPermissions(srv, actorId).edit_any_message) {
          send(ws, { type: 'server:error', message: 'You can only edit your own messages.' });
          send(ws, { type: 'message:updated', message: msg });
          return;
        }
      }
      const clean = event.content.trimEnd();
      if (!clean) return;
      msg.content = clean;
      msg.edited = true;
      msg.updatedAt = new Date().toISOString();
      if (srv && actorId && actorId !== msg.authorId) {
        const chName = srv.channels.find((c) => c.id === event.channelId)?.name || event.channelId;
        appendAuditLog(srv, 'message:edit', actorId, `#${chName}`, clean.slice(0, 60));
        broadcastServer(srv);
      }
      scheduleSave();
      broadcastToChannel(event.channelId, { type: 'message:updated', message: msg });
      return;
    }

    case 'message:delete': {
      const list = state.messages[event.channelId];
      if (!list) return;
      const deletedMsg = list.find((m) => m.id === event.messageId);
      if (!deletedMsg) return;
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === event.channelId));
      const targetCh = srv?.channels.find((c) => c.id === event.channelId);
      if (srv && targetCh && actorId && !canViewChannel(srv, targetCh, actorId)) {
        send(ws, { type: 'server:error', message: 'You do not have access to this hidden channel.' });
        return;
      }
      if (actorId && actorId !== deletedMsg.authorId) {
        if (!srv || !getMemberPermissions(srv, actorId).delete_any_message) {
          send(ws, { type: 'server:error', message: 'You do not have Delete Any Message permission.' });
          send(ws, { type: 'message:created', message: deletedMsg });
          return;
        }
      }
      state.messages[event.channelId] = list.filter((m) => m.id !== event.messageId);
      if (srv) {
        const chName = srv.channels.find((c) => c.id === event.channelId)?.name || event.channelId;
        const preview = deletedMsg.content ? deletedMsg.content.slice(0, 60) : '[attachment]';
        const authorName = state.users[deletedMsg.authorId]?.username || deletedMsg.authorId;
        appendAuditLog(srv, 'message:delete', actorId || deletedMsg.authorId, `#${chName}`, `${authorName}: ${preview}`);
        broadcastServer(srv);
      }
      scheduleSave();
      broadcastToChannel(event.channelId, { type: 'message:deleted', channelId: event.channelId, messageId: event.messageId });
      return;
    }

    case 'message:react': {
      const list = state.messages[event.channelId];
      if (!list) return;
      const msg = list.find((m) => m.id === event.messageId);
      if (!msg) return;
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === event.channelId));
      const targetCh = srv?.channels.find((c) => c.id === event.channelId);
      if (srv && targetCh && actorId && !canViewChannel(srv, targetCh, actorId)) return;
      const existing = msg.reactions.find((r) => r.emoji === event.emoji);
      if (existing) {
        if (existing.userIds.includes(event.userId)) {
          existing.userIds = existing.userIds.filter((uid) => uid !== event.userId);
          if (existing.userIds.length === 0) {
            msg.reactions = msg.reactions.filter((r) => r.emoji !== event.emoji);
          }
        } else {
          existing.userIds.push(event.userId);
        }
      } else {
        msg.reactions.push({ emoji: event.emoji, userIds: [event.userId] });
      }
      scheduleSave();
      broadcastToChannel(event.channelId, { type: 'message:updated', message: msg });
      return;
    }

    case 'message:pin': {
      const list = state.messages[event.channelId];
      if (!list) return;
      const msg = list.find((m) => m.id === event.messageId);
      if (!msg) return;
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === event.channelId));
      const targetCh = srv?.channels.find((c) => c.id === event.channelId);
      if (srv && targetCh && actorId && !canViewChannel(srv, targetCh, actorId)) {
        send(ws, { type: 'server:error', message: 'You do not have access to this hidden channel.' });
        return;
      }
      if (srv && actorId && !getMemberPermissions(srv, actorId).pin_messages) {
        send(ws, { type: 'server:error', message: 'Your role does not have Pin Messages permission.' });
        return;
      }
      msg.pinned = event.pinned;
      if (srv) {
        const chName = srv.channels.find((c) => c.id === event.channelId)?.name || event.channelId;
        appendAuditLog(
          srv,
          'message:pin',
          actorId || msg.authorId,
          `#${chName}`,
          event.pinned ? 'Pinned a message' : 'Unpinned a message'
        );
        broadcastServer(srv);
      }
      scheduleSave();
      broadcastToChannel(event.channelId, { type: 'message:updated', message: msg });
      return;
    }

    case 'voice:join': {
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === event.channelId));
      const targetCh = srv?.channels.find((c) => c.id === event.channelId);
      if (srv && targetCh && actorId && !canViewChannel(srv, targetCh, actorId)) {
        send(ws, { type: 'server:error', message: 'You do not have access to this hidden channel.' });
        return;
      }
      if (srv && actorId && !getMemberPermissions(srv, actorId).connect_voice) {
        send(ws, { type: 'server:error', message: 'Your role does not have Connect to Voice permission.' });
        return;
      }
      removeUserFromAllCalls(event.userId);
      removeUserFromAllStreams(event.userId);
      // Always start hard-muted with speaker active/ready
      voiceStates[event.userId] = {
        userId: event.userId,
        channelId: event.channelId,
        muted: true,
        deafened: false,
        speaking: false,
        streaming: false,
      };
      broadcastVoiceStates();
      return;
    }

    case 'voice:leave': {
      removeUserFromAllCalls(event.userId);
      removeUserFromAllStreams(event.userId);
      if (voiceStates[event.userId]) {
        delete voiceStates[event.userId];
        broadcastVoiceStates();
      }
      return;
    }

    case 'voice:update': {
      const existing = voiceStates[event.userId];
      if (!existing) return;
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === existing.channelId));
      const isModAction = !!actorId && actorId !== event.userId;
      if (isModAction && srv) {
        const perms = getMemberPermissions(srv, actorId);
        if (event.muted !== undefined && !perms.mute_members) {
          send(ws, { type: 'server:error', message: 'Your role does not have Mute Members permission.' });
          return;
        }
        if (event.deafened !== undefined && !perms.deafen_members) {
          send(ws, { type: 'server:error', message: 'Your role does not have Deafen Members permission.' });
          return;
        }
      } else if (!isModAction && srv && actorId && event.muted === false) {
        if (!getMemberPermissions(srv, actorId).speak_voice) {
          send(ws, { type: 'server:error', message: 'Your role does not have Speak in Voice permission.' });
          return;
        }
      }
      if (event.muted !== undefined) {
        existing.muted = event.muted;
        if (event.muted) existing.speaking = false;
      }
      if (event.deafened !== undefined) {
        existing.deafened = event.deafened;
        if (event.deafened) {
          existing.muted = true;
          existing.speaking = false;
        }
      }
      if (event.speaking !== undefined) existing.speaking = existing.muted ? false : event.speaking;
      if (isModAction && srv) {
        const targetName = state.users[event.userId]?.username || event.userId;
        const actionLabel = event.deafened !== undefined
          ? event.deafened ? 'Deafened' : 'Undeafened'
          : event.muted ? 'Muted' : 'Unmuted';
        appendAuditLog(srv, 'voice:moderate', actorId, targetName, actionLabel);
        broadcastServer(srv);
      }
      broadcastVoiceStates();
      return;
    }

    case 'call:start': {
      const dm = state.dms.find((d) => d.id === event.dmId);
      if (!dm || !state.users[event.userId]) return;
      removeUserFromAllCalls(event.userId);
      removeUserFromAllStreams(event.userId);
      if (!activeCalls[event.dmId]) {
        activeCalls[event.dmId] = {
          dmId: event.dmId,
          startedBy: event.userId,
          startedAt: new Date().toISOString(),
          participantIds: [event.userId],
        };
      } else if (!activeCalls[event.dmId].participantIds.includes(event.userId)) {
        activeCalls[event.dmId].participantIds.push(event.userId);
      }
      // Hard-muted mic, speaker active by default
      voiceStates[event.userId] = {
        userId: event.userId,
        channelId: event.dmId,
        muted: true,
        deafened: false,
        speaking: false,
        streaming: false,
      };
      broadcast({ type: 'calls:updated', activeCalls });
      broadcast({ type: 'voice:updated', voiceStates });
      return;
    }

    case 'call:join': {
      const call = activeCalls[event.dmId];
      if (!call || !state.users[event.userId]) return;
      removeUserFromAllCalls(event.userId);
      removeUserFromAllStreams(event.userId);
      if (!activeCalls[event.dmId]) {
        activeCalls[event.dmId] = {
          dmId: event.dmId,
          startedBy: event.userId,
          startedAt: new Date().toISOString(),
          participantIds: [event.userId],
        };
      } else if (!activeCalls[event.dmId].participantIds.includes(event.userId)) {
        activeCalls[event.dmId].participantIds.push(event.userId);
      }
      // Hard-muted mic, speaker active by default
      voiceStates[event.userId] = {
        userId: event.userId,
        channelId: event.dmId,
        muted: true,
        deafened: false,
        speaking: false,
        streaming: false,
      };
      broadcast({ type: 'calls:updated', activeCalls });
      broadcast({ type: 'voice:updated', voiceStates });
      return;
    }

    case 'call:leave': {
      removeUserFromAllStreams(event.userId);
      const changed = removeUserFromCall(event.dmId, event.userId);
      if (voiceStates[event.userId]?.channelId === event.dmId) {
        delete voiceStates[event.userId];
        broadcast({ type: 'voice:updated', voiceStates });
      }
      if (changed) {
        broadcast({ type: 'calls:updated', activeCalls });
      }
      return;
    }

    case 'stream:start': {
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === event.channelId));
      const targetCh = srv?.channels.find((c) => c.id === event.channelId);
      if (srv && targetCh && actorId && !canViewChannel(srv, targetCh, actorId)) {
        send(ws, { type: 'server:error', message: 'You do not have access to this hidden channel.' });
        return;
      }
      if (srv && actorId) {
        const perms = getMemberPermissions(srv, actorId);
        if (!perms.stream_video) {
          send(ws, { type: 'server:error', message: 'Your role does not have Stream Video permission.' });
          return;
        }
        if ((event.fps >= 60 || event.height > 1080) && !perms.stream_high_res) {
          send(ws, { type: 'server:error', message: 'Your role does not have High-Res Streaming (60fps+) permission.' });
          return;
        }
      }
      const key = `${event.channelId}:${event.userId}`;
      activeStreams[key] = {
        key,
        channelId: event.channelId,
        userId: event.userId,
        width: event.width,
        height: event.height,
        fps: event.fps,
        viewerIds: [],
        startedAt: new Date().toISOString(),
      };
      if (voiceStates[event.userId]) {
        voiceStates[event.userId].streaming = true;
        broadcastVoiceStates();
      }
      broadcastStreams();
      return;
    }

    case 'stream:stop': {
      const key = `${event.channelId}:${event.userId}`;
      if (activeStreams[key]) {
        delete activeStreams[key];
        broadcastStreams();
      }
      if (voiceStates[event.userId]?.streaming) {
        voiceStates[event.userId].streaming = false;
        broadcastVoiceStates();
      }
      return;
    }

    case 'stream:watch': {
      const srv = state.servers.find((s) => s.channels.some((c) => c.id === event.channelId));
      const targetCh = srv?.channels.find((c) => c.id === event.channelId);
      if (srv && targetCh && actorId && !canViewChannel(srv, targetCh, actorId)) {
        send(ws, { type: 'server:error', message: 'You do not have access to this hidden channel.' });
        return;
      }
      const key = `${event.channelId}:${event.streamerId}`;
      const stream = activeStreams[key];
      if (!stream) return;
      if (!stream.viewerIds.includes(event.viewerId) && event.viewerId !== event.streamerId) {
        stream.viewerIds.push(event.viewerId);
        broadcastStreams();
      }
      return;
    }

    case 'stream:unwatch': {
      const key = `${event.channelId}:${event.streamerId}`;
      const stream = activeStreams[key];
      if (!stream) return;
      const next = stream.viewerIds.filter((id) => id !== event.viewerId);
      if (next.length !== stream.viewerIds.length) {
        stream.viewerIds = next;
        broadcastStreams();
      }
      return;
    }

    case 'rtc:signal': {
      sendToUser(event.toUserId, {
        type: 'rtc:signal',
        dmId: event.dmId,
        fromUserId: event.fromUserId,
        toUserId: event.toUserId,
        signal: event.signal,
      });
      return;
    }

    case 'dm:create': {
      if (!state.users[event.creatorId]) return;
      const resolvedIds: string[] = [];
      for (const raw of event.participantIds || []) {
        const u = state.users[raw] || resolveUser(raw);
        if (u) resolvedIds.push(u.id);
      }
      const uniqueIds = Array.from(new Set([event.creatorId, ...resolvedIds]));
      const isGroup = event.isGroup === true || uniqueIds.length > 2 || !!event.name?.trim();

      if (!isGroup) {
        if (uniqueIds.length < 2) return;
        const existing = state.dms.find(
          (d) =>
            !d.isGroup &&
            d.participantIds.length === 2 &&
            uniqueIds.every((id) => d.participantIds.includes(id))
        );
        if (existing) {
          send(ws, { type: 'dm:upserted', dm: existing });
          return;
        }
      }

      const dm: DirectMessageChannel = {
        id: makeId('dm'),
        name: isGroup ? event.name?.trim().slice(0, 40) || 'Group Chat' : '',
        isGroup,
        ownerId: isGroup ? event.creatorId : undefined,
        participantIds: uniqueIds,
        activityLogs: isGroup ? [] : undefined,
        createdAt: new Date().toISOString(),
      };
      state.dms.unshift(dm);
      state.messages[dm.id] = [];
      scheduleSave();
      broadcast({ type: 'dm:upserted', dm });
      return;
    }

    case 'dm:update': {
      const dm = state.dms.find((d) => d.id === event.dmId);
      if (!dm || !dm.isGroup) return;
      const changes: string[] = [];
      if (event.patch.name !== undefined) {
        const clean = event.patch.name.trim().slice(0, 40);
        if (clean && clean !== dm.name) {
          dm.name = clean;
          changes.push(`name → ${clean}`);
        }
      }
      if (event.patch.avatarUrl !== undefined) {
        const nextUrl = event.patch.avatarUrl.trim() || undefined;
        if (nextUrl !== dm.avatarUrl) {
          dm.avatarUrl = nextUrl;
          changes.push(nextUrl ? 'avatar' : 'removed avatar');
        }
      }
      if (changes.length > 0) {
        appendGroupActivity(dm, 'group:updated', actorId || dm.ownerId || '', changes.join(', '));
        scheduleSave();
        broadcast({ type: 'dm:upserted', dm });
      }
      return;
    }

    case 'dm:addMember': {
      const dm = state.dms.find((d) => d.id === event.dmId);
      if (!dm) return;
      const target = resolveUser(event.targetUsernameOrId);
      if (!target) {
        send(ws, { type: 'server:error', message: `User "${event.targetUsernameOrId}" not found.` });
        return;
      }
      if (!dm.participantIds.includes(target.id)) {
        dm.participantIds.push(target.id);
        if (dm.participantIds.length > 2) {
          dm.isGroup = true;
          if (!dm.name) dm.name = 'Group Chat';
          if (!dm.ownerId) dm.ownerId = actorId || dm.participantIds[0];
        }
        appendGroupActivity(dm, 'member:added', actorId || target.id, target.username);
        scheduleSave();
        broadcast({ type: 'dm:upserted', dm });
      }
      return;
    }

    case 'dm:addMembers': {
      const dm = state.dms.find((d) => d.id === event.dmId);
      if (!dm) return;
      const missing: string[] = [];
      let addedCount = 0;
      for (const raw of event.targets || []) {
        const clean = raw.trim();
        if (!clean) continue;
        const target = state.users[clean] || resolveUser(clean);
        if (!target) {
          missing.push(clean);
          continue;
        }
        if (!dm.participantIds.includes(target.id)) {
          dm.participantIds.push(target.id);
          appendGroupActivity(dm, 'member:added', actorId || target.id, target.username);
          addedCount++;
        }
      }
      if (addedCount > 0) {
        if (dm.participantIds.length > 2) {
          dm.isGroup = true;
          if (!dm.name) dm.name = 'Group Chat';
          if (!dm.ownerId) dm.ownerId = actorId || dm.participantIds[0];
        }
        scheduleSave();
        broadcast({ type: 'dm:upserted', dm });
      }
      if (missing.length > 0) {
        send(ws, {
          type: 'server:error',
          message: `User(s) not found: ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? '...' : ''}`,
        });
      }
      return;
    }

    case 'dm:transferOwnership': {
      const dm = state.dms.find((d) => d.id === event.dmId);
      if (!dm || !dm.isGroup) return;
      if (dm.ownerId && actorId && dm.ownerId !== actorId) {
        send(ws, { type: 'server:error', message: 'Only the group owner can transfer ownership.' });
        return;
      }
      if (!dm.participantIds.includes(event.newOwnerId)) return;
      dm.ownerId = event.newOwnerId;
      const nextName = state.users[event.newOwnerId]?.username || event.newOwnerId;
      appendGroupActivity(dm, 'owner:transferred', actorId || event.newOwnerId, nextName);
      scheduleSave();
      broadcast({ type: 'dm:upserted', dm });
      return;
    }

    case 'dm:removeMember': {
      const dm = state.dms.find((d) => d.id === event.dmId);
      if (!dm) return;
      const targetUser = state.users[event.userId];
      const next = dm.participantIds.filter((id) => id !== event.userId);
      if (next.length === dm.participantIds.length) return;
      dm.participantIds = next;
      // Clean up call/stream state if removed user was active in this DM
      if (removeUserFromCall(dm.id, event.userId)) {
        broadcast({ type: 'calls:updated', activeCalls });
      }
      removeUserFromAllStreams(event.userId);
      if (voiceStates[event.userId]?.channelId === dm.id) {
        delete voiceStates[event.userId];
        broadcast({ type: 'voice:updated', voiceStates });
      }
      if (dm.participantIds.length === 0) {
        delete activeCalls[dm.id];
        state.dms = state.dms.filter((d) => d.id !== dm.id);
        delete state.messages[dm.id];
        scheduleSave();
        broadcast({ type: 'dm:deleted', dmId: dm.id });
      } else {
        if (dm.ownerId === event.userId) dm.ownerId = dm.participantIds[0];
        appendGroupActivity(dm, 'member:removed', actorId || event.userId, targetUser?.username || event.userId);
        scheduleSave();
        broadcast({ type: 'dm:upserted', dm });
      }
      return;
    }

    case 'dm:leave': {
      const dm = state.dms.find((d) => d.id === event.dmId);
      if (!dm) return;
      const leaverUser = state.users[event.userId];
      dm.participantIds = dm.participantIds.filter((id) => id !== event.userId);
      if (removeUserFromCall(dm.id, event.userId)) {
        broadcast({ type: 'calls:updated', activeCalls });
      }
      removeUserFromAllStreams(event.userId);
      if (voiceStates[event.userId]?.channelId === dm.id) {
        delete voiceStates[event.userId];
        broadcast({ type: 'voice:updated', voiceStates });
      }
      if (dm.participantIds.length === 0) {
        delete activeCalls[dm.id];
        state.dms = state.dms.filter((d) => d.id !== dm.id);
        delete state.messages[dm.id];
        scheduleSave();
        broadcast({ type: 'dm:deleted', dmId: dm.id });
      } else {
        if (dm.ownerId === event.userId) dm.ownerId = dm.participantIds[0];
        appendGroupActivity(dm, 'member:left', event.userId, leaverUser?.username || event.userId);
        scheduleSave();
        broadcast({ type: 'dm:upserted', dm });
      }
      return;
    }

    case 'friend:add': {
      const target = resolveUser(event.targetUsernameOrId);
      if (!target || target.id === event.userId) {
        send(ws, { type: 'server:error', message: `User "${event.targetUsernameOrId}" not found.` });
        return;
      }
      const list = state.friends[event.userId] || [];
      if (!list.includes(target.id)) {
        list.push(target.id);
        state.friends[event.userId] = list;
        const other = state.friends[target.id] || [];
        if (!other.includes(event.userId)) {
          other.push(event.userId);
          state.friends[target.id] = other;
        }
        scheduleSave();
      }
      broadcast({ type: 'friends:updated', userId: event.userId, friendIds: state.friends[event.userId] });
      broadcast({ type: 'friends:updated', userId: target.id, friendIds: state.friends[target.id] });
      return;
    }

    case 'friend:remove': {
      const list = state.friends[event.userId] || [];
      state.friends[event.userId] = list.filter((id) => id !== event.friendId);
      scheduleSave();
      broadcast({ type: 'friends:updated', userId: event.userId, friendIds: state.friends[event.userId] });
      return;
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, clients: clientUsers.size });
  });

  app.get('/api/state', (_req, res) => {
    res.json(getSnapshotForUser(''));
  });

  app.post('/api/upload', (req, res) => {
    try {
      const { name, mimeType, dataUrl } = req.body as {
        name?: string;
        mimeType?: string;
        dataUrl?: string;
      };
      if (!name || !mimeType || !dataUrl) {
        return res.status(400).json({ error: 'Missing file payload.' });
      }
      const match = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
      if (!match) {
        return res.status(400).json({ error: 'Invalid base64 data URL.' });
      }
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length > 5 * 1024 * 1024) {
        return res.status(413).json({ error: 'File exceeds 5 MB limit.' });
      }
      const safeExt = path.extname(name).replace(/[^a-zA-Z0-9.]/g, '').slice(0, 8) || '.bin';
      const fileId = makeId('att');
      const fileName = `${fileId}${safeExt}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, fileName), buffer);

      const attachment: Attachment = {
        id: fileId,
        name: name.slice(0, 80),
        url: `/uploads/${fileName}`,
        mimeType,
        size: buffer.length,
      };
      return res.json(attachment);
    } catch (err) {
      console.error('Upload error:', err);
      return res.status(500).json({ error: 'Failed to store upload.' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    clientUsers.set(ws, '');
    send(ws, { type: 'state:init', state: getSnapshotForUser(''), youId: '' });

    ws.on('message', (raw) => {
      try {
        const event = JSON.parse(raw.toString()) as ClientEvent;
        handleClientEvent(ws, event);
      } catch (err) {
        console.error('Invalid WS message:', err);
      }
    });

    ws.on('close', () => {
      const uid = clientUsers.get(ws);
      clientUsers.delete(ws);
      if (uid) {
        const stillConnected = Array.from(clientUsers.values()).includes(uid);
        if (!stillConnected) {
          removeUserFromAllStreams(uid);
          removeUserFromAllCalls(uid);
          if (voiceStates[uid]) {
            delete voiceStates[uid];
            broadcastVoiceStates();
          }
        }
      }
      broadcast({ type: 'presence:update', onlineUserIds: getOnlineUserIds() });
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Voxcord server listening on http://0.0.0.0:${PORT} (WS at /ws)`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
