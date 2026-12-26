import type { Channel, Role, RolePermissions, Server } from './types.ts';

export type PermissionGroup =
  | 'Server & Channels'
  | 'Roles & Members'
  | 'Messaging & Media'
  | 'Voice & Streaming';

export interface PermissionMeta {
  key: keyof RolePermissions;
  group: PermissionGroup;
  label: string;
  description: string;
}

export const PERMISSION_GROUPS: PermissionGroup[] = [
  'Server & Channels',
  'Roles & Members',
  'Messaging & Media',
  'Voice & Streaming',
];

export const PERMISSION_KEYS: PermissionMeta[] = [
  // Server & Channels
  {
    key: 'manage_server',
    group: 'Server & Channels',
    label: 'Manage Server',
    description: 'Edit server name, icon, description, announcement, and delete server',
  },
  {
    key: 'manage_channels',
    group: 'Server & Channels',
    label: 'Manage Channels',
    description: 'Create, rename, edit topics, and delete channels',
  },
  {
    key: 'reorder_channels',
    group: 'Server & Channels',
    label: 'Reorder Channels',
    description: 'Move channels up and down inside categories',
  },
  {
    key: 'manage_categories',
    group: 'Server & Channels',
    label: 'Manage Categories',
    description: 'Create, rename, nest, and delete channel categories',
  },
  {
    key: 'view_audit_log',
    group: 'Server & Channels',
    label: 'View Audit Log',
    description: 'Browse recorded server actions and deletions',
  },
  {
    key: 'manage_invites',
    group: 'Server & Channels',
    label: 'Manage Invites',
    description: 'Regenerate and manage server invite codes',
  },
  {
    key: 'view_hidden_channels',
    group: 'Server & Channels',
    label: 'View Hidden Channels',
    description: 'See and access hidden private channels across the server',
  },

  // Roles & Members
  {
    key: 'manage_roles',
    group: 'Roles & Members',
    label: 'Manage Roles',
    description: 'Create, edit, configure permissions, and delete roles',
  },
  {
    key: 'assign_roles',
    group: 'Roles & Members',
    label: 'Assign Roles',
    description: 'Assign or remove existing roles on members',
  },
  {
    key: 'kick_members',
    group: 'Roles & Members',
    label: 'Kick / Remove Members',
    description: 'Remove members from the server',
  },
  {
    key: 'view_member_stats',
    group: 'Roles & Members',
    label: 'View Member Stats',
    description: 'Access live member totals, online counts, and role breakdowns',
  },

  // Messaging & Media
  {
    key: 'send_messages',
    group: 'Messaging & Media',
    label: 'Send Messages',
    description: 'Post text messages in server channels',
  },
  {
    key: 'edit_any_message',
    group: 'Messaging & Media',
    label: 'Edit Any Message',
    description: 'Edit messages sent by any member in server channels',
  },
  {
    key: 'delete_any_message',
    group: 'Messaging & Media',
    label: 'Delete Any Message',
    description: 'Delete messages sent by any member in server channels',
  },
  {
    key: 'pin_messages',
    group: 'Messaging & Media',
    label: 'Pin Messages',
    description: 'Pin and unpin messages inside channels',
  },
  {
    key: 'attach_media',
    group: 'Messaging & Media',
    label: 'Attach Media',
    description: 'Upload images, audio files, and text snippets',
  },
  {
    key: 'send_voice_messages',
    group: 'Messaging & Media',
    label: 'Send Voice Messages',
    description: 'Record and send voice-note clips to text channels',
  },
  {
    key: 'mention_everyone',
    group: 'Messaging & Media',
    label: 'Mention @everyone',
    description: 'Highlight and notify everyone using @everyone',
  },

  // Voice & Streaming
  {
    key: 'connect_voice',
    group: 'Voice & Streaming',
    label: 'Connect to Voice',
    description: 'Join voice and stage channels (always starts muted)',
  },
  {
    key: 'speak_voice',
    group: 'Voice & Streaming',
    label: 'Speak in Voice',
    description: 'Unmute microphone inside voice and stage channels',
  },
  {
    key: 'mute_members',
    group: 'Voice & Streaming',
    label: 'Mute Members',
    description: 'Server-mute other members in voice and stage channels',
  },
  {
    key: 'deafen_members',
    group: 'Voice & Streaming',
    label: 'Deafen Members',
    description: 'Server-deafen other members in voice and stage channels',
  },
  {
    key: 'stream_video',
    group: 'Voice & Streaming',
    label: 'Stream Video / Screen',
    description: 'Start standard screen sharing (720p/1080p 30fps)',
  },
  {
    key: 'stream_high_res',
    group: 'Voice & Streaming',
    label: 'Stream High-Res (60fps+)',
    description: 'Use 1080p60 and 1440p60 high-framerate stream presets',
  },
];

export const ALL_PERMISSIONS: RolePermissions = {
  manage_server: true,
  manage_channels: true,
  reorder_channels: true,
  manage_categories: true,
  view_audit_log: true,
  manage_invites: true,
  view_hidden_channels: true,
  manage_roles: true,
  assign_roles: true,
  kick_members: true,
  view_member_stats: true,
  send_messages: true,
  edit_any_message: true,
  delete_any_message: true,
  pin_messages: true,
  attach_media: true,
  send_voice_messages: true,
  mention_everyone: true,
  connect_voice: true,
  speak_voice: true,
  mute_members: true,
  deafen_members: true,
  stream_video: true,
  stream_high_res: true,
};

export const DEFAULT_MEMBER_PERMISSIONS: RolePermissions = {
  manage_server: false,
  manage_channels: false,
  reorder_channels: false,
  manage_categories: false,
  view_audit_log: false,
  manage_invites: false,
  view_hidden_channels: false,
  manage_roles: false,
  assign_roles: false,
  kick_members: false,
  view_member_stats: true,
  send_messages: true,
  edit_any_message: false,
  delete_any_message: false,
  pin_messages: true,
  attach_media: true,
  send_voice_messages: true,
  mention_everyone: true,
  connect_voice: true,
  speak_voice: true,
  mute_members: false,
  deafen_members: false,
  stream_video: true,
  stream_high_res: true,
};

type LegacyPermissions = Partial<RolePermissions> & {
  manageServer?: boolean;
  manageChannels?: boolean;
  manageRoles?: boolean;
  kickMembers?: boolean;
  viewAuditLogs?: boolean;
  sendMessages?: boolean;
  attachMedia?: boolean;
  streamVoice?: boolean;
};

function readBool(
  raw: LegacyPermissions | undefined,
  key: keyof RolePermissions,
  fallback: boolean,
  legacyKey?: keyof LegacyPermissions
): boolean {
  if (!raw) return fallback;
  const val = raw[key];
  if (typeof val === 'boolean') return val;
  if (legacyKey && typeof raw[legacyKey] === 'boolean') return Boolean(raw[legacyKey]);
  return fallback;
}

export function normalizeRolePermissions(role?: Role): RolePermissions {
  const raw = role?.permissions as LegacyPermissions | undefined;
  if (!raw) return { ...DEFAULT_MEMBER_PERMISSIONS };

  return {
    manage_server: readBool(raw, 'manage_server', false, 'manageServer'),
    manage_channels: readBool(raw, 'manage_channels', false, 'manageChannels'),
    reorder_channels: readBool(raw, 'reorder_channels', false, 'manageChannels'),
    manage_categories: readBool(raw, 'manage_categories', false, 'manageChannels'),
    view_audit_log: readBool(raw, 'view_audit_log', false, 'viewAuditLogs'),
    manage_invites: readBool(raw, 'manage_invites', false, 'manageServer'),
    view_hidden_channels: readBool(raw, 'view_hidden_channels', false, 'manageChannels'),
    manage_roles: readBool(raw, 'manage_roles', false, 'manageRoles'),
    assign_roles: readBool(raw, 'assign_roles', false, 'manageRoles'),
    kick_members: readBool(raw, 'kick_members', false, 'kickMembers'),
    view_member_stats: readBool(raw, 'view_member_stats', true),
    send_messages: readBool(raw, 'send_messages', true, 'sendMessages'),
    edit_any_message: readBool(raw, 'edit_any_message', false),
    delete_any_message: readBool(raw, 'delete_any_message', false),
    pin_messages: readBool(raw, 'pin_messages', true),
    attach_media: readBool(raw, 'attach_media', true, 'attachMedia'),
    send_voice_messages: readBool(raw, 'send_voice_messages', true, 'attachMedia'),
    mention_everyone: readBool(raw, 'mention_everyone', true),
    connect_voice: readBool(raw, 'connect_voice', true, 'streamVoice'),
    speak_voice: readBool(raw, 'speak_voice', true, 'streamVoice'),
    mute_members: readBool(raw, 'mute_members', false),
    deafen_members: readBool(raw, 'deafen_members', false),
    stream_video: readBool(raw, 'stream_video', true, 'streamVoice'),
    stream_high_res: readBool(raw, 'stream_high_res', true, 'streamVoice'),
  };
}

export function getMemberPermissions(
  server: Server | undefined,
  userId: string
): RolePermissions {
  if (!server) return { ...ALL_PERMISSIONS };
  // Server owner always retains full control so they can never lock themselves out
  if (server.ownerId === userId) return { ...ALL_PERMISSIONS };

  const member = server.members.find((m) => m.userId === userId);
  if (!member) return { ...DEFAULT_MEMBER_PERMISSIONS };

  const assignedRoles = member.roleIds
    .map((rid) => server.roles.find((r) => r.id === rid))
    .filter((r): r is Role => !!r);

  if (assignedRoles.length === 0) {
    return { ...DEFAULT_MEMBER_PERMISSIONS };
  }

  const normalized = assignedRoles.map((r) => normalizeRolePermissions(r));
  const result = { ...DEFAULT_MEMBER_PERMISSIONS };
  for (const meta of PERMISSION_KEYS) {
    result[meta.key] = normalized.some((p) => p[meta.key]);
  }
  return result;
}

export function canViewChannel(
  server: Server | undefined,
  channel: Channel | undefined,
  userId: string
): boolean {
  if (!channel) return false;
  if (!channel.hidden) return true;
  if (!server || !userId) return false;
  if (server.ownerId === userId) return true;

  const perms = getMemberPermissions(server, userId);
  if (perms.manage_channels || perms.view_hidden_channels) return true;

  if (channel.allowedMemberIds?.includes(userId)) return true;

  const member = server.members.find((m) => m.userId === userId);
  if (!member) return false;
  const allowedRoles = channel.allowedRoleIds || [];
  if (allowedRoles.length > 0 && member.roleIds.some((rid) => allowedRoles.includes(rid))) {
    return true;
  }
  return false;
}
