import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Hash,
  Headphones,
  HeadphoneOff,
  Lock,
  Mic,
  MicOff,
  MonitorPlay,
  PhoneCall,
  Plus,
  Settings,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ActiveCall,
  ActiveStream,
  Category,
  ChannelType,
  DirectMessageChannel,
  Server,
  StreamPreset,
  UserProfile,
  VoiceParticipant,
} from '../shared/types.ts';
import { canViewChannel } from '../shared/permissions.ts';
import { Avatar, getStatusLabel } from './Avatar.tsx';
import { VoiceControlBar } from './VoiceControlBar.tsx';

interface ChannelSidebarProps {
  mode: 'home' | 'server';
  server?: Server;
  dms: DirectMessageChannel[];
  users: Record<string, UserProfile>;
  onlineUserIds: string[];
  currentUser: UserProfile;
  activeChannelId: string | null;
  activeHomeTab: 'friends' | string;
  unreadByChannel: Record<string, number>;
  voiceStates: Record<string, VoiceParticipant>;
  activeCalls: Record<string, ActiveCall>;
  activeStreams: Record<string, ActiveStream>;
  connectedVoiceServer?: Server;
  connectedCallDm?: DirectMessageChannel;
  localMuted: boolean;
  localDeafened: boolean;
  isSharingScreen: boolean;
  canManageChannels?: boolean;
  canConnectVoice?: boolean;
  canStreamVoice?: boolean;
  canStreamHighRes?: boolean;
  onSelectChannel: (channelId: string) => void;
  onJoinVoice: (channelId: string) => void;
  onSelectFriends: () => void;
  onSelectDm: (dmId: string) => void;
  onOpenCreateDm: () => void;
  onOpenServerSettings: () => void;
  onCreateChannel: (
    categoryId: string,
    name: string,
    type: ChannelType,
    options?: { hidden?: boolean; allowedRoleIds?: string[]; allowedMemberIds?: string[] }
  ) => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onStartScreenShare: (preset: StreamPreset) => void;
  onStopScreenShare: () => void;
  onLeaveVoice: () => void;
  onOpenProfilePopover: () => void;
}

export function ChannelSidebar({
  mode,
  server,
  dms,
  users,
  onlineUserIds,
  currentUser,
  activeChannelId,
  activeHomeTab,
  unreadByChannel,
  voiceStates,
  activeCalls,
  activeStreams,
  connectedVoiceServer,
  connectedCallDm,
  localMuted,
  localDeafened,
  isSharingScreen,
  canManageChannels = true,
  canConnectVoice = true,
  canStreamVoice = true,
  canStreamHighRes = true,
  onSelectChannel,
  onJoinVoice,
  onSelectFriends,
  onSelectDm,
  onOpenCreateDm,
  onOpenServerSettings,
  onCreateChannel,
  onToggleMute,
  onToggleDeafen,
  onStartScreenShare,
  onStopScreenShare,
  onLeaveVoice,
  onOpenProfilePopover,
}: ChannelSidebarProps) {
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [addingCatId, setAddingCatId] = useState<string | null>(null);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelType, setNewChannelType] = useState<ChannelType>('text');
  const [newChannelHidden, setNewChannelHidden] = useState(false);
  const [newAllowedRoleIds, setNewAllowedRoleIds] = useState<string[]>([]);
  const [newAllowedMemberIds, setNewAllowedMemberIds] = useState<string[]>([]);

  const myVoiceState = voiceStates[currentUser.id];
  const connectedVoiceChannel =
    myVoiceState && connectedVoiceServer
      ? connectedVoiceServer.channels.find((c) => c.id === myVoiceState.channelId)
      : undefined;

  const isMutedDisplay = myVoiceState ? myVoiceState.muted : localMuted;
  const isDeafenedDisplay = myVoiceState ? myVoiceState.deafened : localDeafened;

  const toggleCategory = (catId: string) => {
    setCollapsedCats((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const resetCreateChannel = () => {
    setNewChannelName('');
    setNewChannelHidden(false);
    setNewAllowedRoleIds([]);
    setNewAllowedMemberIds([]);
    setAddingCatId(null);
  };

  const handleSubmitChannel = (catId: string) => {
    if (!newChannelName.trim()) return;
    onCreateChannel(
      catId,
      newChannelName.trim(),
      newChannelType,
      newChannelHidden
        ? {
            hidden: true,
            allowedRoleIds: newAllowedRoleIds,
            allowedMemberIds: newAllowedMemberIds,
          }
        : undefined
    );
    resetCreateChannel();
  };

  const toggleNewRole = (roleId: string) => {
    setNewAllowedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  };

  const toggleNewMember = (userId: string) => {
    setNewAllowedMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const getDmDisplay = (dm: DirectMessageChannel) => {
    if (dm.isGroup) {
      return {
        title: dm.name || 'Group Chat',
        subtitle: `${dm.participantIds.length} member${dm.participantIds.length === 1 ? '' : 's'}`,
        peer: undefined,
      };
    }
    const peerId = dm.participantIds.find((id) => id !== currentUser.id) || currentUser.id;
    const peer = users[peerId];
    return {
      title: peer?.username || 'Direct Message',
      subtitle:
        peer?.customStatus ||
        (peer ? getStatusLabel(peer.status, onlineUserIds.includes(peer.id)) : ''),
      peer,
    };
  };

  const renderCategoryTree = (cat: Category, depth = 0) => {
    if (!server) return null;
    const isCollapsed = !!collapsedCats[cat.id];
    const catChannels = server.channels
      .filter((c) => c.categoryId === cat.id && canViewChannel(server, c, currentUser.id))
      .sort((a, b) => a.position - b.position);
    const childCategories = server.categories
      .filter((c) => c.parentId === cat.id)
      .sort((a, b) => a.position - b.position);

    return (
      <div key={cat.id} className={`space-y-0.5 ${depth > 0 ? 'pl-2.5' : ''}`}>
        <div className="flex items-center justify-between px-1 group">
          <button
            type="button"
            onClick={() => toggleCategory(cat.id)}
            className="flex items-center gap-0.5 text-[11px] font-semibold tracking-wider text-[#949ba4] hover:text-[#dbdee1] min-w-0 flex-1 py-1"
          >
            {isCollapsed ? (
              <ChevronRight className="w-3 h-3 shrink-0" />
            ) : (
              <ChevronDown className="w-3 h-3 shrink-0" />
            )}
            <span className="truncate uppercase">{cat.name}</span>
          </button>
          {canManageChannels && (
            <button
              type="button"
              onClick={() => {
                setAddingCatId(addingCatId === cat.id ? null : cat.id);
                const lower = cat.name.toLowerCase();
                setNewChannelType(
                  lower.includes('stage') ? 'stage' : lower.includes('voice') ? 'voice' : 'text'
                );
                setNewChannelName('');
                setNewChannelHidden(false);
                setNewAllowedRoleIds([]);
                setNewAllowedMemberIds([]);
              }}
              title={`Create channel in ${cat.name}`}
              className="p-0.5 text-[#949ba4] hover:text-[#f2f3f5] rounded opacity-70 hover:opacity-100"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {addingCatId === cat.id && (
          <div className="mx-1 mb-1.5 p-2 rounded bg-[#232428] space-y-2 border border-[#3f4147]">
            <div className="flex items-center gap-1 bg-[#1e1f22] p-0.5 rounded">
              {(['text', 'voice', 'stage'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNewChannelType(t)}
                  className={`flex-1 py-1 text-[11px] font-medium rounded capitalize ${
                    newChannelType === t
                      ? 'bg-[#35373c] text-white'
                      : 'text-[#949ba4] hover:text-[#dbdee1]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={newChannelName}
              onChange={(e) => setNewChannelName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSubmitChannel(cat.id);
                if (e.key === 'Escape') resetCreateChannel();
              }}
              placeholder={
                newChannelType === 'text'
                  ? 'new-channel'
                  : newChannelType === 'stage'
                  ? 'Stream Stage'
                  : 'Voice Room'
              }
              className="w-full px-2 py-1 text-xs bg-[#1e1f22] text-[#f2f3f5] rounded outline-none focus:ring-1 focus:ring-[#5865f2]"
              autoFocus
            />
            <label className="flex items-center gap-2 text-[11px] text-[#dbdee1] cursor-pointer select-none px-0.5">
              <input
                type="checkbox"
                checked={newChannelHidden}
                onChange={(e) => setNewChannelHidden(e.target.checked)}
                className="accent-[#5865f2]"
              />
              <Lock className="w-3 h-3 text-[#f0b232] shrink-0" />
              <span>Hidden Channel</span>
            </label>
            {newChannelHidden && (
              <div className="space-y-1.5 pt-1 border-t border-[#3f4147]/50 max-h-36 overflow-y-auto scrollbar-thin">
                {server.roles.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#949ba4]">
                      Allowed Roles
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {server.roles.map((r) => {
                        const selected = newAllowedRoleIds.includes(r.id);
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => toggleNewRole(r.id)}
                            className={`px-1.5 py-0.5 rounded text-[10px] border transition-colors ${
                              selected
                                ? 'bg-[#1e1f22] border-current font-semibold'
                                : 'border-[#3f4147] text-[#949ba4] hover:text-[#dbdee1]'
                            }`}
                            style={selected ? { color: r.color } : undefined}
                          >
                            {r.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                {server.members.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#949ba4]">
                      Allowed Members
                    </div>
                    <div className="space-y-0.5">
                      {server.members.map((m) => {
                        const u = users[m.userId];
                        if (!u || m.userId === server.ownerId) return null;
                        return (
                          <label
                            key={m.userId}
                            className="flex items-center gap-1.5 text-[11px] text-[#dbdee1] cursor-pointer hover:bg-[#2b2d31] px-1 py-0.5 rounded"
                          >
                            <input
                              type="checkbox"
                              checked={newAllowedMemberIds.includes(m.userId)}
                              onChange={() => toggleNewMember(m.userId)}
                              className="accent-[#5865f2]"
                            />
                            <span className="truncate">{u.username}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="flex items-center justify-end gap-1">
              <button
                type="button"
                onClick={resetCreateChannel}
                className="p-1 text-[#949ba4] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleSubmitChannel(cat.id)}
                className="px-2 py-0.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-[11px] font-medium"
              >
                Add
              </button>
            </div>
          </div>
        )}

        {!isCollapsed && (
          <>
            {catChannels.map((ch) => {
              const isVoiceOrStage = ch.type === 'voice' || ch.type === 'stage';
              const isActive = activeChannelId === ch.id;
              const unread = unreadByChannel[ch.id] || 0;
              const participants = isVoiceOrStage
                ? Object.values(voiceStates).filter((vs) => vs.channelId === ch.id)
                : [];
              const hasLiveStream =
                isVoiceOrStage &&
                Object.values(activeStreams).some((st) => st.channelId === ch.id);

              return (
                <div key={ch.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (ch.type === 'text') {
                        onSelectChannel(ch.id);
                      } else {
                        onSelectChannel(ch.id);
                        if (canConnectVoice) onJoinVoice(ch.id);
                      }
                    }}
                    title={
                      isVoiceOrStage && !canConnectVoice
                        ? 'Your role cannot join voice/stage channels'
                        : undefined
                    }
                    className={`relative w-full flex items-center gap-2 px-2 py-1.5 rounded text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#404249] text-white'
                        : unread > 0
                        ? 'text-white hover:bg-[#35373c]'
                        : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
                    }`}
                  >
                    {unread > 0 && !isActive && (
                      <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-1 h-2 bg-white rounded-r" />
                    )}
                    {ch.type === 'text' ? (
                      <Hash className="w-4 h-4 text-[#80848e] shrink-0" />
                    ) : ch.type === 'stage' ? (
                      <MonitorPlay className="w-4 h-4 text-[#80848e] shrink-0" />
                    ) : (
                      <Volume2 className="w-4 h-4 text-[#80848e] shrink-0" />
                    )}
                    <span className="truncate flex-1 text-left">{ch.name}</span>
                    {ch.hidden && (
                      <Lock
                        className="w-3 h-3 text-[#f0b232]/85 shrink-0"
                        aria-label="Hidden channel"
                      />
                    )}
                    {hasLiveStream && (
                      <span className="px-1.5 py-0.5 rounded bg-[#f23f43] text-white text-[9px] font-bold tracking-wide shrink-0">
                        LIVE
                      </span>
                    )}
                    {unread > 0 && !isActive && (
                      <span className="px-1.5 min-w-[18px] h-[16px] rounded-full bg-[#f23f43] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {unread}
                      </span>
                    )}
                  </button>

                  {participants.length > 0 && (
                    <div className="pl-7 pr-1 py-0.5 space-y-1">
                      {participants.map((p) => {
                        const pu = users[p.userId];
                        if (!pu) return null;
                        return (
                          <div
                            key={p.userId}
                            className="flex items-center gap-2 py-0.5 px-1 rounded text-xs text-[#dbdee1]"
                          >
                            <Avatar
                              user={pu}
                              size="xs"
                              speaking={p.speaking && !p.muted}
                              isOnline={onlineUserIds.includes(pu.id)}
                            />
                            <span
                              className={`truncate flex-1 ${
                                p.speaking && !p.muted
                                  ? 'text-[#f2f3f5] font-medium'
                                  : 'text-[#949ba4]'
                              }`}
                            >
                              {pu.username}
                            </span>
                            {p.streaming && (
                              <span className="text-[9px] font-bold text-[#f23f43]">LIVE</span>
                            )}
                            {p.deafened ? (
                              <HeadphoneOff className="w-3 h-3 text-[#f23f43] shrink-0" />
                            ) : p.muted ? (
                              <MicOff className="w-3 h-3 text-[#f23f43] shrink-0" />
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {childCategories.map((child) => renderCategoryTree(child, depth + 1))}
          </>
        )}
      </div>
    );
  };

  const rootCategories = server
    ? server.categories
        .filter((c) => !c.parentId || !server.categories.some((p) => p.id === c.parentId))
        .sort((a, b) => a.position - b.position)
    : [];

  return (
    <aside className="flex-1 min-w-0 md:flex-none md:w-[240px] shrink-0 bg-[#2b2d31] flex flex-col h-full select-none border-r border-[#1f2023]">
      {/* Header */}
      {mode === 'server' && server ? (
        <div className="h-12 px-3 flex items-center justify-between gap-1 border-b border-[#1f2023] shrink-0">
          <button
            type="button"
            onClick={onOpenServerSettings}
            className="flex items-center gap-1.5 text-left font-semibold text-[15px] text-[#f2f3f5] hover:text-white truncate flex-1 min-w-0 focus-visible:outline-none px-1"
            title={server.description || 'Server Settings'}
          >
            <span className="truncate">{server.name}</span>
          </button>
          <button
            type="button"
            onClick={onOpenServerSettings}
            title="Server Settings"
            className="p-1.5 rounded text-[#949ba4] hover:text-[#f2f3f5] hover:bg-[#35373c] shrink-0"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      ) : mode === 'server' ? (
        <div className="h-12 px-4 flex items-center border-b border-[#1f2023] shrink-0">
          <span className="text-sm font-semibold text-[#949ba4]">Servers</span>
        </div>
      ) : (
        <div className="h-12 px-3 flex items-center border-b border-[#1f2023] shrink-0">
          <span className="text-sm font-semibold text-[#f2f3f5] px-1">Direct Messages</span>
        </div>
      )}

      {/* Scrollable List */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-2 py-3 space-y-4">
        {mode === 'server' && server ? (
          rootCategories.map((cat) => renderCategoryTree(cat, 0))
        ) : mode === 'server' ? (
          <div className="px-2 py-6 text-xs text-[#6d737b] leading-relaxed">
            No servers yet. Click + to create or join one.
          </div>
        ) : (
          <div className="space-y-3">
            <button
              type="button"
              onClick={onSelectFriends}
              className={`w-full flex items-center gap-3 px-2.5 py-2 rounded text-sm font-medium transition-colors ${
                activeHomeTab === 'friends'
                  ? 'bg-[#404249] text-white'
                  : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Friends</span>
            </button>

            <div className="pt-2 space-y-1">
              <div className="flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold tracking-wider text-[#949ba4] uppercase">
                  Direct Messages
                </span>
                <button
                  type="button"
                  onClick={onOpenCreateDm}
                  title="Create Group Chat"
                  className="text-[#949ba4] hover:text-white p-0.5 rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {dms.length === 0 ? (
                <div className="px-2 py-4 text-xs text-[#6d737b] leading-relaxed">
                  No conversations yet. Click + to create a Group Chat.
                </div>
              ) : (
                dms.map((dm) => {
                  const { title, subtitle, peer } = getDmDisplay(dm);
                  const isActive = activeHomeTab === dm.id;
                  const unread = unreadByChannel[dm.id] || 0;
                  return (
                    <button
                      key={dm.id}
                      type="button"
                      onClick={() => onSelectDm(dm.id)}
                      className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded transition-colors ${
                        isActive
                          ? 'bg-[#404249] text-white'
                          : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
                      }`}
                    >
                      {dm.isGroup ? (
                        <div className="w-8 h-8 rounded-full bg-[#5865f2] text-white flex items-center justify-center shrink-0 overflow-hidden">
                          {dm.avatarUrl ? (
                            <img
                              src={dm.avatarUrl}
                              alt={title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Users className="w-4 h-4" />
                          )}
                        </div>
                      ) : (
                        <Avatar
                          user={peer}
                          size="sm"
                          showStatus
                          isOnline={peer ? onlineUserIds.includes(peer.id) : false}
                        />
                      )}
                      <div className="min-w-0 flex-1 text-left">
                        <div className="text-sm font-medium truncate">{title}</div>
                        {subtitle && (
                          <div className="text-[11px] text-[#949ba4] truncate">{subtitle}</div>
                        )}
                      </div>
                      {activeCalls[dm.id] && (
                        <PhoneCall
                          className="w-3.5 h-3.5 text-[#23a55a] shrink-0"
                          aria-label="Active call"
                        />
                      )}
                      {unread > 0 && !isActive && (
                        <span className="px-1.5 min-w-[18px] h-[16px] rounded-full bg-[#f23f43] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Connected Voice / Stage / Group Call Bar */}
      {myVoiceState &&
        (connectedVoiceChannel && connectedVoiceServer ? (
          <VoiceControlBar
            channelName={connectedVoiceChannel.name}
            serverName={connectedVoiceServer.name}
            voiceState={myVoiceState}
            isSharingScreen={isSharingScreen}
            canStreamVideo={canStreamVoice}
            canStreamHighRes={canStreamHighRes}
            onStartScreenShare={onStartScreenShare}
            onStopScreenShare={onStopScreenShare}
            onDisconnect={onLeaveVoice}
          />
        ) : connectedCallDm ? (
          <VoiceControlBar
            channelName={connectedCallDm.isGroup ? connectedCallDm.name || 'Group Chat' : 'Direct Call'}
            serverName={`${activeCalls[connectedCallDm.id]?.participantIds.length || 1} in call`}
            voiceState={myVoiceState}
            isSharingScreen={isSharingScreen}
            onStartScreenShare={onStartScreenShare}
            onStopScreenShare={onStopScreenShare}
            onDisconnect={onLeaveVoice}
          />
        ) : null)}

      {/* Bottom User Profile & Standard Mic / Speaker Controls (NO Push-to-Talk) */}
      <div className="bg-[#232428] px-2 py-1.5 flex items-center justify-between gap-1 border-t border-[#1e1f22] shrink-0">
        <button
          type="button"
          onClick={onOpenProfilePopover}
          className="flex items-center gap-2 p-1 rounded hover:bg-[#35373c] transition-colors min-w-0 flex-1 text-left"
          title="Edit profile & switch accounts"
        >
          <Avatar
            user={currentUser}
            size="sm"
            showStatus
            isOnline={currentUser.status !== 'invisible'}
            statusBorderColor="#232428"
          />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-[13px] font-semibold text-[#f2f3f5] truncate">
              {currentUser.username}
            </div>
            <div className="text-[11px] text-[#949ba4] truncate">
              {currentUser.customStatus || getStatusLabel(currentUser.status)}
            </div>
          </div>
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            title={isMutedDisplay ? 'Unmute microphone' : 'Mute microphone'}
            className={`p-1.5 rounded hover:bg-[#35373c] transition-colors ${
              isMutedDisplay ? 'text-[#f23f43]' : 'text-[#b5bac1] hover:text-[#f2f3f5]'
            }`}
          >
            {isMutedDisplay ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleDeafen}
            title={isDeafenedDisplay ? 'Undeafen speaker' : 'Deafen speaker'}
            className={`p-1.5 rounded hover:bg-[#35373c] transition-colors ${
              isDeafenedDisplay ? 'text-[#f23f43]' : 'text-[#b5bac1] hover:text-[#f2f3f5]'
            }`}
          >
            {isDeafenedDisplay ? (
              <HeadphoneOff className="w-4 h-4" />
            ) : (
              <Headphones className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>
    </aside>
  );
}
