export type UserStatus = 'online' | 'idle' | 'dnd' | 'invisible';

export type ChannelType = 'text' | 'voice' | 'stage';

export interface UserProfile {
  id: string;
  username: string;
  avatarUrl?: string;
  avatarColor: string;
  status: UserStatus;
  customStatus: string;
  bio: string;
  createdAt: string;
}

export interface RolePermissions {
  // Server & Channels
  manage_server: boolean;
  manage_channels: boolean;
  reorder_channels: boolean;
  manage_categories: boolean;
  view_audit_log: boolean;
  manage_invites: boolean;
  view_hidden_channels: boolean;
  // Roles & Members
  manage_roles: boolean;
  assign_roles: boolean;
  kick_members: boolean;
  view_member_stats: boolean;
  // Messaging & Media
  send_messages: boolean;
  edit_any_message: boolean;
  delete_any_message: boolean;
  pin_messages: boolean;
  attach_media: boolean;
  send_voice_messages: boolean;
  mention_everyone: boolean;
  // Voice & Streaming
  connect_voice: boolean;
  speak_voice: boolean;
  mute_members: boolean;
  deafen_members: boolean;
  stream_video: boolean;
  stream_high_res: boolean;
}

export interface Role {
  id: string;
  serverId: string;
  name: string;
  color: string;
  position: number;
  hoist?: boolean;
  permissions?: Partial<RolePermissions>;
}

export interface AuditLogEntry {
  id: string;
  action:
    | 'server:update'
    | 'invite:regenerate'
    | 'category:create'
    | 'category:update'
    | 'category:delete'
    | 'channel:create'
    | 'channel:update'
    | 'channel:reorder'
    | 'channel:delete'
    | 'role:create'
    | 'role:update'
    | 'role:delete'
    | 'member:join'
    | 'member:leave'
    | 'member:kick'
    | 'member:setRoles'
    | 'voice:moderate'
    | 'message:edit'
    | 'message:delete'
    | 'message:pin';
  actorId: string;
  target: string;
  details: string;
  createdAt: string;
}

export interface Category {
  id: string;
  serverId: string;
  name: string;
  parentId?: string;
  position: number;
}

export interface Channel {
  id: string;
  serverId: string;
  categoryId: string;
  name: string;
  type: ChannelType;
  topic: string;
  position: number;
  hidden?: boolean;
  allowedRoleIds?: string[];
  allowedMemberIds?: string[];
}

export interface ServerMember {
  userId: string;
  roleIds: string[];
  joinedAt: string;
}

export interface Server {
  id: string;
  name: string;
  description?: string;
  iconUrl?: string;
  iconColor: string;
  initials: string;
  announcement?: string;
  inviteCode?: string;
  ownerId: string;
  members: ServerMember[];
  roles: Role[];
  categories: Category[];
  channels: Channel[];
  auditLogs?: AuditLogEntry[];
}

export interface GroupActivityEntry {
  id: string;
  action: 'member:added' | 'member:removed' | 'member:left' | 'owner:transferred' | 'group:updated';
  actorId: string;
  target: string;
  createdAt: string;
}

export interface DirectMessageChannel {
  id: string;
  name: string;
  avatarUrl?: string;
  isGroup: boolean;
  ownerId?: string;
  participantIds: string[];
  activityLogs?: GroupActivityEntry[];
  createdAt: string;
}

export interface Attachment {
  id: string;
  name: string;
  url: string;
  mimeType: string;
  size: number;
}

export interface Reaction {
  emoji: string;
  userIds: string[];
}

export interface Message {
  id: string;
  channelId: string; // works for both server channels and DM channels
  authorId: string;
  content: string;
  replyToId?: string;
  attachments: Attachment[];
  reactions: Reaction[];
  pinned: boolean;
  edited: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface VoiceParticipant {
  userId: string;
  channelId: string;
  muted: boolean;
  deafened: boolean;
  speaking: boolean;
  streaming?: boolean;
}

export interface StreamPreset {
  id: string;
  label: string;
  width: number;
  height: number;
  fps: number;
  maxBitrate: number; // bps
}

export const STREAM_PRESETS: StreamPreset[] = [
  { id: '720p30', label: '720p 30fps', width: 1280, height: 720, fps: 30, maxBitrate: 2_500_000 },
  { id: '1080p30', label: '1080p 30fps', width: 1920, height: 1080, fps: 30, maxBitrate: 4_500_000 },
  { id: '1080p60', label: '1080p 60fps', width: 1920, height: 1080, fps: 60, maxBitrate: 6_500_000 },
  { id: '1440p60', label: '1440p 60fps', width: 2560, height: 1440, fps: 60, maxBitrate: 10_000_000 },
];

export interface ActiveStream {
  key: string; // `${channelId}:${userId}`
  channelId: string;
  userId: string;
  width: number;
  height: number;
  fps: number;
  viewerIds: string[];
  startedAt: string;
}

export interface ActiveCall {
  dmId: string;
  startedBy: string;
  startedAt: string;
  participantIds: string[];
}

export interface RtcSignalPayload {
  sdp?: { type: 'offer' | 'answer' | 'pranswer' | 'rollback'; sdp?: string };
  candidate?: { candidate?: string; sdpMid?: string | null; sdpMLineIndex?: number | null; usernameFragment?: string | null };
}

export interface AppStateSnapshot {
  users: Record<string, UserProfile>;
  servers: Server[];
  dms: DirectMessageChannel[];
  messages: Record<string, Message[]>;
  voiceStates: Record<string, VoiceParticipant>; // keyed by userId
  activeCalls: Record<string, ActiveCall>; // keyed by dmId
  activeStreams: Record<string, ActiveStream>; // keyed by `${channelId}:${userId}`
  onlineUserIds: string[];
  friends: Record<string, string[]>; // userId -> friendIds
}

// Client -> Server WebSocket events
export type ClientEvent =
  | { type: 'auth:identify'; userId: string }
  | { type: 'profile:create'; username: string; avatarColor?: string }
  | { type: 'profile:update'; userId: string; patch: Partial<Pick<UserProfile, 'username' | 'avatarUrl' | 'avatarColor' | 'status' | 'customStatus' | 'bio'>> }
  | { type: 'server:create'; name: string; iconColor: string; ownerId: string }
  | { type: 'server:join'; serverId: string; userId: string }
  | { type: 'server:update'; serverId: string; patch: Partial<Pick<Server, 'name' | 'description' | 'iconColor' | 'iconUrl' | 'initials' | 'announcement' | 'inviteCode'>> }
  | { type: 'server:leave'; serverId: string; userId: string }
  | { type: 'server:delete'; serverId: string }
  | { type: 'invite:regenerate'; serverId: string }
  | { type: 'category:create'; serverId: string; name: string; parentId?: string }
  | { type: 'category:update'; serverId: string; categoryId: string; patch: Partial<Pick<Category, 'name' | 'parentId' | 'position'>> }
  | { type: 'category:delete'; serverId: string; categoryId: string }
  | { type: 'channel:create'; serverId: string; categoryId: string; name: string; channelType: ChannelType; topic?: string; hidden?: boolean; allowedRoleIds?: string[]; allowedMemberIds?: string[] }
  | { type: 'channel:update'; serverId: string; channelId: string; patch: Partial<Pick<Channel, 'name' | 'topic' | 'categoryId' | 'position' | 'hidden' | 'allowedRoleIds' | 'allowedMemberIds'>> }
  | { type: 'channel:reorder'; serverId: string; categoryId: string; orderedChannelIds: string[] }
  | { type: 'channel:delete'; serverId: string; channelId: string }
  | { type: 'role:create'; serverId: string; name: string; color: string; hoist?: boolean; permissions?: RolePermissions }
  | { type: 'role:update'; serverId: string; roleId: string; name: string; color: string; hoist?: boolean; permissions?: RolePermissions }
  | { type: 'role:delete'; serverId: string; roleId: string }
  | { type: 'member:setRoles'; serverId: string; userId: string; roleIds: string[] }
  | { type: 'member:kick'; serverId: string; userId: string }
  | { type: 'message:send'; id: string; channelId: string; authorId: string; content: string; replyToId?: string; attachments?: Attachment[] }
  | { type: 'message:edit'; channelId: string; messageId: string; content: string }
  | { type: 'message:delete'; channelId: string; messageId: string }
  | { type: 'message:react'; channelId: string; messageId: string; emoji: string; userId: string }
  | { type: 'message:pin'; channelId: string; messageId: string; pinned: boolean }
  | { type: 'voice:join'; channelId: string; userId: string }
  | { type: 'voice:leave'; userId: string }
  | { type: 'voice:update'; userId: string; muted?: boolean; deafened?: boolean; speaking?: boolean }
  | { type: 'call:start'; dmId: string; userId: string }
  | { type: 'call:join'; dmId: string; userId: string }
  | { type: 'call:leave'; dmId: string; userId: string }
  | { type: 'stream:start'; channelId: string; userId: string; width: number; height: number; fps: number }
  | { type: 'stream:stop'; channelId: string; userId: string }
  | { type: 'stream:watch'; channelId: string; streamerId: string; viewerId: string }
  | { type: 'stream:unwatch'; channelId: string; streamerId: string; viewerId: string }
  | { type: 'rtc:signal'; dmId: string; fromUserId: string; toUserId: string; signal: RtcSignalPayload }
  | { type: 'dm:create'; participantIds: string[]; name?: string; creatorId: string; isGroup?: boolean }
  | { type: 'dm:update'; dmId: string; patch: Partial<Pick<DirectMessageChannel, 'name' | 'avatarUrl'>> }
  | { type: 'dm:addMember'; dmId: string; targetUsernameOrId: string }
  | { type: 'dm:addMembers'; dmId: string; targets: string[] }
  | { type: 'dm:removeMember'; dmId: string; userId: string }
  | { type: 'dm:transferOwnership'; dmId: string; newOwnerId: string }
  | { type: 'dm:leave'; dmId: string; userId: string }
  | { type: 'friend:add'; userId: string; targetUsernameOrId: string }
  | { type: 'friend:remove'; userId: string; friendId: string };

// Server -> Client WebSocket events
export type ServerEvent =
  | { type: 'state:init'; state: AppStateSnapshot; youId: string }
  | { type: 'presence:update'; onlineUserIds: string[] }
  | { type: 'user:upserted'; user: UserProfile }
  | { type: 'server:upserted'; server: Server }
  | { type: 'server:deleted'; serverId: string }
  | { type: 'server:error'; message: string }
  | { type: 'dm:upserted'; dm: DirectMessageChannel }
  | { type: 'dm:deleted'; dmId: string }
  | { type: 'message:created'; message: Message }
  | { type: 'message:updated'; message: Message }
  | { type: 'message:deleted'; channelId: string; messageId: string }
  | { type: 'voice:updated'; voiceStates: Record<string, VoiceParticipant> }
  | { type: 'calls:updated'; activeCalls: Record<string, ActiveCall> }
  | { type: 'streams:updated'; activeStreams: Record<string, ActiveStream> }
  | { type: 'rtc:signal'; dmId: string; fromUserId: string; toUserId: string; signal: RtcSignalPayload }
  | { type: 'friends:updated'; userId: string; friendIds: string[] };
