/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  Headphones,
  HeadphoneOff,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorPlay,
  MonitorUp,
  MonitorX,
  PhoneCall,
  PhoneOff,
  Plus,
  Server as ServerIcon,
  Volume2,
  X,
} from 'lucide-react';
import { STREAM_PRESETS, type StreamPreset } from './shared/types.ts';
import { canViewChannel, getMemberPermissions } from './shared/permissions.ts';
import { useChatSocket } from './hooks/useChatSocket.ts';
import { useGroupCall } from './hooks/useGroupCall.ts';
import { Avatar } from './components/Avatar.tsx';
import { ServerBar } from './components/ServerBar.tsx';
import { ChannelSidebar } from './components/ChannelSidebar.tsx';
import { ChatArea } from './components/ChatArea.tsx';
import { MemberList } from './components/MemberList.tsx';
import { GroupMemberSidebar } from './components/GroupMemberSidebar.tsx';
import { GroupCallPanel } from './components/GroupCallPanel.tsx';
import { StreamViewerPanel } from './components/StreamViewerPanel.tsx';
import { FriendsView } from './components/FriendsView.tsx';
import { UserProfilePopover } from './components/UserProfilePopover.tsx';
import { AccountSettingsModal } from './components/AccountSettingsModal.tsx';
import { ServerSettingsModal } from './components/ServerSettingsModal.tsx';
import { CreateJoinServerModal } from './components/CreateJoinServerModal.tsx';
import { CreateGroupModal } from './components/CreateGroupModal.tsx';
import { AddGroupMembersModal } from './components/AddGroupMembersModal.tsx';
import { GroupSettingsModal } from './components/GroupSettingsModal.tsx';
import { MemberProfileCard } from './components/MemberProfileCard.tsx';
import { WelcomeProfileModal } from './components/WelcomeProfileModal.tsx';

export default function App() {
  const {
    snapshot,
    activeUserId,
    savedAccountIds,
    connected,
    errorToast,
    clearError,
    unreadByChannel,
    setActiveChannelForUnread,
    sendEvent,
    switchAccount,
    createAccount,
    signOut,
    registerRtcListener,
  } = useChatSocket();

  const [activeView, setActiveView] = useState<'home' | 'server'>('server');
  const [activeServerId, setActiveServerId] = useState<string | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [activeHomeTab, setActiveHomeTab] = useState<'friends' | string>('friends');
  const [mobilePanel, setMobilePanel] = useState<'nav' | 'chat'>('chat');

  const [showProfilePopover, setShowProfilePopover] = useState(false);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [showCreateJoin, setShowCreateJoin] = useState(false);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [showAddGroupMembers, setShowAddGroupMembers] = useState(false);
  const [showGroupSettings, setShowGroupSettings] = useState(false);
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);

  // App launches HARD MUTED with speaker active/ready (no PTT)
  const [localMuted, setLocalMuted] = useState(true);
  const [localDeafened, setLocalDeafened] = useState(false);
  const [stagePresetId, setStagePresetId] = useState<string>(STREAM_PRESETS[2].id);

  const activeCalls = useMemo(() => snapshot?.activeCalls || {}, [snapshot]);
  const activeStreams = useMemo(() => snapshot?.activeStreams || {}, [snapshot]);
  const voiceStates = useMemo(() => snapshot?.voiceStates || {}, [snapshot]);
  const myVoiceState = activeUserId ? voiceStates[activeUserId] : undefined;

  const effectiveMuted = myVoiceState ? myVoiceState.muted : localMuted;
  const effectiveDeafened = myVoiceState ? myVoiceState.deafened : localDeafened;

  const {
    joinedChannelId,
    joinedDmId,
    isSharingScreen,
    localScreenStream,
    remoteScreenStreams,
    startOrJoinCall,
    joinVoiceChannel,
    leaveCall,
    startScreenShare,
    stopScreenShare,
  } = useGroupCall({
    activeUserId,
    activeCalls,
    voiceStates,
    muted: effectiveMuted,
    deafened: effectiveDeafened,
    sendEvent,
    registerRtcListener,
  });

  const currentUser = snapshot && activeUserId ? snapshot.users[activeUserId] : undefined;

  const myServers = useMemo(() => {
    if (!snapshot || !activeUserId) return [];
    return snapshot.servers.filter((s) => s.members.some((m) => m.userId === activeUserId));
  }, [snapshot, activeUserId]);

  // Keep activeServerId valid and auto-select newly created/joined servers
  const [prevServerIds, setPrevServerIds] = useState<string[]>([]);
  useEffect(() => {
    const currentIds = myServers.map((s) => s.id);
    if (prevServerIds.length > 0 && currentIds.length > prevServerIds.length) {
      const added = currentIds.find((id) => !prevServerIds.includes(id));
      if (added) {
        setActiveServerId(added);
        setActiveView('server');
        setMobilePanel('chat');
      }
    } else if (activeServerId && !currentIds.includes(activeServerId)) {
      setActiveServerId(currentIds[0] || null);
      setActiveChannelId(null);
    }
    if (currentIds.join(',') !== prevServerIds.join(',')) {
      setPrevServerIds(currentIds);
    }
  }, [activeServerId, myServers, prevServerIds]);

  const activeServer = useMemo(
    () => myServers.find((s) => s.id === activeServerId) || myServers[0],
    [myServers, activeServerId]
  );

  const activePerms = useMemo(
    () => getMemberPermissions(activeServer, activeUserId),
    [activeServer, activeUserId]
  );

  const savedUsers = useMemo(
    () =>
      snapshot
        ? savedAccountIds
            .map((id) => snapshot.users[id])
            .filter((u): u is NonNullable<typeof u> => !!u)
        : [],
    [snapshot, savedAccountIds]
  );

  const visibleServerChannels = useMemo(
    () =>
      activeServer
        ? activeServer.channels.filter((c) => canViewChannel(activeServer, c, activeUserId))
        : [],
    [activeServer, activeUserId]
  );

  const activeChannel = useMemo(
    () =>
      visibleServerChannels.find((c) => c.id === activeChannelId) ||
      visibleServerChannels.find((c) => c.type === 'text') ||
      visibleServerChannels[0],
    [visibleServerChannels, activeChannelId]
  );

  const myDms = useMemo(() => {
    if (!snapshot || !activeUserId) return [];
    return snapshot.dms.filter((d) => d.participantIds.includes(activeUserId));
  }, [snapshot, activeUserId]);

  const activeDm = useMemo(
    () =>
      activeView === 'home' && activeHomeTab !== 'friends'
        ? myDms.find((d) => d.id === activeHomeTab)
        : undefined,
    [activeView, activeHomeTab, myDms]
  );

  useEffect(() => {
    if (activeView === 'home' && activeHomeTab !== 'friends' && !activeDm) {
      setActiveHomeTab('friends');
    }
  }, [activeView, activeHomeTab, activeDm]);

  useEffect(() => {
    if (activeView === 'server' && activeChannel && activeChannel.type === 'text') {
      setActiveChannelForUnread(activeChannel.id);
    } else if (activeView === 'home' && activeDm) {
      setActiveChannelForUnread(activeDm.id);
    } else {
      setActiveChannelForUnread(null);
    }
  }, [activeView, activeChannel, activeDm, setActiveChannelForUnread]);

  const unreadByServer = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of myServers) {
      let total = 0;
      for (const ch of s.channels) {
        if (!canViewChannel(s, ch, activeUserId)) continue;
        total += unreadByChannel[ch.id] || 0;
      }
      if (total > 0) counts[s.id] = total;
    }
    return counts;
  }, [myServers, unreadByChannel, activeUserId]);

  const memberRoleMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    if (activeServer) {
      for (const m of activeServer.members) {
        map[m.userId] = m.roleIds;
      }
    }
    return map;
  }, [activeServer]);

  const connectedVoiceServer = useMemo(() => {
    if (!snapshot || !myVoiceState) return undefined;
    return snapshot.servers.find((s) => s.channels.some((c) => c.id === myVoiceState.channelId));
  }, [snapshot, myVoiceState]);

  const connectedCallDm = useMemo(() => {
    if (!snapshot || !joinedDmId) return undefined;
    return snapshot.dms.find((d) => d.id === joinedDmId);
  }, [snapshot, joinedDmId]);

  const incomingCall = useMemo(() => {
    if (!snapshot || !activeUserId) return undefined;
    for (const dm of myDms) {
      const call = activeCalls[dm.id];
      if (!call) continue;
      if (call.participantIds.includes(activeUserId)) continue;
      if (activeView === 'home' && activeHomeTab === dm.id) continue;
      return { dm, call };
    }
    return undefined;
  }, [snapshot, activeUserId, myDms, activeCalls, activeView, activeHomeTab]);

  if (!snapshot) {
    return (
      <div className="h-[100dvh] w-full bg-[#1e1f22] flex items-center justify-center text-sm text-[#949ba4]">
        Connecting to Voxcord WebSocket server...
      </div>
    );
  }

  const streamsForChannel = (channelId: string) =>
    Object.values(activeStreams).filter((s) => s.channelId === channelId);

  const handleSelectServer = (serverId: string) => {
    setActiveServerId(serverId);
    setActiveView('server');
    const srv = myServers.find((s) => s.id === serverId);
    const visible = srv ? srv.channels.filter((c) => canViewChannel(srv, c, activeUserId)) : [];
    const first = visible.find((c) => c.type === 'text') || visible[0];
    if (first) setActiveChannelId(first.id);
  };

  const handleStartDm = (peerId: string) => {
    if (!activeUserId) return;
    const existing = myDms.find(
      (d) => !d.isGroup && d.participantIds.length === 2 && d.participantIds.includes(peerId)
    );
    if (existing) {
      setActiveView('home');
      setActiveHomeTab(existing.id);
      setMobilePanel('chat');
      return;
    }
    sendEvent({
      type: 'dm:create',
      creatorId: activeUserId,
      participantIds: [peerId],
      isGroup: false,
    });
    setActiveView('home');
    setMobilePanel('chat');
  };

  const getDmTitle = () => {
    if (!activeDm) return 'Direct Message';
    if (activeDm.isGroup) return activeDm.name || 'Group Chat';
    const peerId = activeDm.participantIds.find((id) => id !== activeUserId) || activeUserId;
    return snapshot.users[peerId]?.username || 'Direct Message';
  };

  const handleToggleMute = () => {
    const nextMuted = !effectiveMuted;
    if (!nextMuted && connectedVoiceServer && !activePerms.speak_voice) {
      return;
    }
    setLocalMuted(nextMuted);
    if (myVoiceState && activeUserId) {
      sendEvent({
        type: 'voice:update',
        userId: activeUserId,
        muted: nextMuted,
        speaking: nextMuted ? false : myVoiceState.speaking,
      });
    }
  };

  const handleToggleDeafen = () => {
    const nextDeafened = !effectiveDeafened;
    setLocalDeafened(nextDeafened);
    // Deafening also hard-mutes mic; undeafening keeps mic muted until explicitly unmuted
    const nextMuted = nextDeafened ? true : effectiveMuted;
    setLocalMuted(nextMuted);
    if (myVoiceState && activeUserId) {
      sendEvent({
        type: 'voice:update',
        userId: activeUserId,
        deafened: nextDeafened,
        muted: nextMuted,
        speaking: nextMuted ? false : myVoiceState.speaking,
      });
    }
  };

  const handleWatchStream = (channelId: string, streamerId: string) => {
    if (!activeUserId) return;
    sendEvent({ type: 'stream:watch', channelId, streamerId, viewerId: activeUserId });
  };

  const handleUnwatchStream = (channelId: string, streamerId: string) => {
    if (!activeUserId) return;
    sendEvent({ type: 'stream:unwatch', channelId, streamerId, viewerId: activeUserId });
  };

  const handleJoinVoiceChannel = (channelId: string) => {
    setLocalMuted(true);
    setLocalDeafened(false);
    setActiveChannelId(channelId);
    setActiveView('server');
    setMobilePanel('chat');
    joinVoiceChannel(channelId);
  };

  const handleStartOrJoinCall = (dmId: string) => {
    setLocalMuted(true);
    setLocalDeafened(false);
    setMobilePanel('chat');
    startOrJoinCall(dmId);
  };

  const handleStartStageShare = (preset: StreamPreset) => {
    startScreenShare(preset);
  };

  const inspectedUser = inspectedUserId ? snapshot.users[inspectedUserId] : undefined;
  const stageParticipants =
    activeChannel && activeChannel.type !== 'text'
      ? Object.values(voiceStates).filter((vs) => vs.channelId === activeChannel.id)
      : [];
  const stageStreams =
    activeChannel && activeChannel.type !== 'text' ? streamsForChannel(activeChannel.id) : [];
  const inActiveStageChannel =
    !!activeChannel &&
    activeChannel.type !== 'text' &&
    (joinedChannelId === activeChannel.id || myVoiceState?.channelId === activeChannel.id);
  const allowedStagePresets = activePerms.stream_high_res
    ? STREAM_PRESETS
    : STREAM_PRESETS.filter((p) => p.fps < 60 && p.height <= 1080);
  const selectedStagePreset =
    allowedStagePresets.find((p) => p.id === stagePresetId) || allowedStagePresets[0];

  return (
    <div className="h-[100dvh] w-full flex flex-col md:flex-row overflow-hidden bg-[#1e1f22]">
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Columns 1 + 2: Server Bar & Channel / DM Sidebar */}
        <div
          className={`${
            mobilePanel === 'nav' ? 'flex w-full' : 'hidden'
          } md:flex md:w-auto h-full shrink-0 overflow-hidden`}
        >
          <ServerBar
            servers={myServers}
            activeView={activeView}
            activeServerId={activeServer?.id || null}
            unreadByServer={unreadByServer}
            onSelectHome={() => setActiveView('home')}
            onSelectServer={handleSelectServer}
            onOpenCreateJoin={() => setShowCreateJoin(true)}
          />

      {/* Column 2: Channel / DM Sidebar */}
      {currentUser && (
        <ChannelSidebar
          mode={activeView === 'home' ? 'home' : 'server'}
          server={activeServer}
          dms={myDms}
          users={snapshot.users}
          onlineUserIds={snapshot.onlineUserIds}
          currentUser={currentUser}
          activeChannelId={activeView === 'server' ? activeChannel?.id || null : null}
          activeHomeTab={activeHomeTab}
          unreadByChannel={unreadByChannel}
          voiceStates={voiceStates}
          activeCalls={activeCalls}
          activeStreams={activeStreams}
          connectedVoiceServer={connectedVoiceServer}
          connectedCallDm={connectedCallDm}
          localMuted={effectiveMuted}
          localDeafened={effectiveDeafened}
          isSharingScreen={isSharingScreen}
          canManageChannels={activeView === 'server' ? activePerms.manage_channels : true}
          canConnectVoice={activeView === 'server' ? activePerms.connect_voice : true}
          canStreamVoice={activeView === 'server' ? activePerms.stream_video : true}
          canStreamHighRes={activeView === 'server' ? activePerms.stream_high_res : true}
          onSelectChannel={(chId) => {
            setActiveChannelId(chId);
            setActiveView('server');
            setMobilePanel('chat');
          }}
          onJoinVoice={handleJoinVoiceChannel}
          onSelectFriends={() => {
            setActiveView('home');
            setActiveHomeTab('friends');
            setMobilePanel('chat');
          }}
          onSelectDm={(dmId) => {
            setActiveView('home');
            setActiveHomeTab(dmId);
            setMobilePanel('chat');
          }}
          onOpenCreateDm={() => setShowCreateGroup(true)}
          onOpenServerSettings={() => setShowServerSettings(true)}
          onCreateChannel={(categoryId, name, channelType, options) => {
            if (!activeServer) return;
            sendEvent({
              type: 'channel:create',
              serverId: activeServer.id,
              categoryId,
              name,
              channelType,
              hidden: options?.hidden,
              allowedRoleIds: options?.allowedRoleIds,
              allowedMemberIds: options?.allowedMemberIds,
            });
          }}
          onToggleMute={handleToggleMute}
          onToggleDeafen={handleToggleDeafen}
          onStartScreenShare={startScreenShare}
          onStopScreenShare={stopScreenShare}
          onLeaveVoice={leaveCall}
          onOpenProfilePopover={() => setShowProfilePopover(true)}
        />
      )}
        </div>

        {/* Columns 3 + 4: Main Area & Member Sidebar */}
        <div
          className={`${
            mobilePanel === 'chat' ? 'flex flex-1 min-w-0' : 'hidden'
          } md:flex md:flex-1 md:min-w-0 h-full overflow-hidden`}
        >
      {!currentUser ? (
        <main className="flex-1 bg-[#313338]" />
      ) : activeView === 'home' && activeHomeTab === 'friends' ? (
        <FriendsView
          users={snapshot.users}
          currentUser={currentUser}
          friendIds={snapshot.friends[activeUserId] || []}
          onlineUserIds={snapshot.onlineUserIds}
          onStartDm={handleStartDm}
          onOpenCreateGroup={() => setShowCreateGroup(true)}
          onAddFriend={(target) => {
            sendEvent({
              type: 'friend:add',
              userId: activeUserId,
              targetUsernameOrId: target,
            });
          }}
          onRemoveFriend={(friendId) => {
            sendEvent({
              type: 'friend:remove',
              userId: activeUserId,
              friendId,
            });
          }}
          onOpenMobileNav={() => setMobilePanel('nav')}
        />
      ) : activeView === 'home' && activeDm ? (
        <>
          <ChatArea
            channelId={activeDm.id}
            channelName={getDmTitle()}
            channelTopic={
              activeDm.isGroup
                ? `${activeDm.participantIds.length} member${activeDm.participantIds.length === 1 ? '' : 's'}`
                : 'Direct Message'
            }
            isDm
            isGroupDm={activeDm.isGroup}
            groupAvatarUrl={activeDm.avatarUrl}
            messages={snapshot.messages[activeDm.id] || []}
            users={snapshot.users}
            mentionableUsers={activeDm.participantIds
              .map((id) => snapshot.users[id])
              .filter((u): u is NonNullable<typeof u> => !!u)}
            currentUserId={activeUserId}
            connected={connected}
            onOpenAddMembers={
              activeDm.isGroup ? () => setShowAddGroupMembers(true) : undefined
            }
            onOpenGroupSettings={
              activeDm.isGroup ? () => setShowGroupSettings(true) : undefined
            }
            hasActiveCall={!!activeCalls[activeDm.id]}
            inCall={joinedDmId === activeDm.id}
            onStartOrJoinCall={() => handleStartOrJoinCall(activeDm.id)}
            onLeaveCall={leaveCall}
            callPanel={
              activeCalls[activeDm.id] ? (
                <GroupCallPanel
                  call={activeCalls[activeDm.id]}
                  streams={streamsForChannel(activeDm.id)}
                  users={snapshot.users}
                  voiceStates={voiceStates}
                  onlineUserIds={snapshot.onlineUserIds}
                  currentUserId={activeUserId}
                  isSharingScreen={isSharingScreen}
                  localScreenStream={localScreenStream}
                  remoteScreenStreams={remoteScreenStreams}
                  onJoin={() => handleStartOrJoinCall(activeDm.id)}
                  onLeave={leaveCall}
                  onToggleMute={handleToggleMute}
                  onToggleDeafen={handleToggleDeafen}
                  onStartScreenShare={startScreenShare}
                  onStopScreenShare={stopScreenShare}
                  onWatchStream={handleWatchStream}
                  onUnwatchStream={handleUnwatchStream}
                />
              ) : undefined
            }
            onSendMessage={(content, replyToId, attachments) => {
              sendEvent({
                type: 'message:send',
                id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                channelId: activeDm.id,
                authorId: activeUserId,
                content,
                replyToId,
                attachments,
              });
            }}
            onEditMessage={(messageId, content) =>
              sendEvent({ type: 'message:edit', channelId: activeDm.id, messageId, content })
            }
            onDeleteMessage={(messageId) =>
              sendEvent({ type: 'message:delete', channelId: activeDm.id, messageId })
            }
            onReactMessage={(messageId, emoji) =>
              sendEvent({
                type: 'message:react',
                channelId: activeDm.id,
                messageId,
                emoji,
                userId: activeUserId,
              })
            }
            onTogglePin={(messageId, pinned) =>
              sendEvent({ type: 'message:pin', channelId: activeDm.id, messageId, pinned })
            }
            onClickAuthor={(uid) => setInspectedUserId(uid)}
            onOpenMobileNav={() => setMobilePanel('nav')}
          />

          {/* Column 4: Group Chat Member List */}
          {activeDm.isGroup && (
            <GroupMemberSidebar
              dm={activeDm}
              users={snapshot.users}
              onlineUserIds={snapshot.onlineUserIds}
              activeCall={activeCalls[activeDm.id]}
              voiceStates={voiceStates}
              currentUserId={activeUserId}
              onOpenAddMembers={() => setShowAddGroupMembers(true)}
              onOpenGroupSettings={() => setShowGroupSettings(true)}
              onRemoveMember={(userId) =>
                sendEvent({
                  type: 'dm:removeMember',
                  dmId: activeDm.id,
                  userId,
                })
              }
              onTransferOwnership={(newOwnerId) =>
                sendEvent({
                  type: 'dm:transferOwnership',
                  dmId: activeDm.id,
                  newOwnerId,
                })
              }
              onLeaveGroup={() => {
                if (joinedDmId === activeDm.id) leaveCall();
                sendEvent({
                  type: 'dm:leave',
                  dmId: activeDm.id,
                  userId: activeUserId,
                });
                setActiveHomeTab('friends');
              }}
              onClickMember={(uid) => setInspectedUserId(uid)}
            />
          )}
        </>
      ) : activeServer && activeChannel && activeChannel.type !== 'text' ? (
        <>
          <main className="flex-1 flex flex-col bg-[#1e1f22] min-w-0">
            <header className="h-12 px-2.5 md:px-4 border-b border-[#2b2d31] bg-[#313338] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-1.5 md:gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobilePanel('nav')}
                  aria-label="Open channels and servers"
                  className="md:hidden p-1.5 -ml-1 rounded-md text-[#b5bac1] hover:text-white active:bg-[#35373c] shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                {activeChannel.type === 'stage' ? (
                  <MonitorPlay className="w-5 h-5 text-[#23a55a] shrink-0" />
                ) : (
                  <Volume2 className="w-5 h-5 text-[#949ba4] shrink-0" />
                )}
                <h2 className="text-sm font-semibold text-[#f2f3f5] truncate flex items-center gap-1.5">
                  {activeChannel.name}
                  {activeChannel.hidden && (
                    <Lock className="w-3.5 h-3.5 text-[#f0b232]/85 shrink-0" aria-label="Hidden channel" />
                  )}
                </h2>
                {activeChannel.topic && (
                  <span className="text-xs text-[#949ba4] truncate hidden md:inline border-l border-[#3f4147] pl-2">
                    {activeChannel.topic}
                  </span>
                )}
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center gap-6">
              {stageStreams.length > 0 && (
                <div className="w-full max-w-4xl">
                  <StreamViewerPanel
                    streams={stageStreams}
                    users={snapshot.users}
                    currentUserId={activeUserId}
                    localScreenStream={localScreenStream}
                    remoteScreenStreams={remoteScreenStreams}
                    onStopLocalStream={stopScreenShare}
                    onWatchStream={handleWatchStream}
                    onUnwatchStream={handleUnwatchStream}
                  />
                </div>
              )}

              {stageParticipants.length > 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-4 max-w-4xl">
                  {stageParticipants.map((vs) => {
                    const user = snapshot.users[vs.userId];
                    if (!user) return null;
                    const isOnline =
                      snapshot.onlineUserIds.includes(user.id) && user.status !== 'invisible';
                    return (
                      <div
                        key={vs.userId}
                        className={`w-36 p-4 rounded-xl bg-[#2b2d31] border flex flex-col items-center gap-2 transition-colors ${
                          vs.speaking && !vs.muted
                            ? 'border-[#23a55a] shadow-[0_0_0_1px_#23a55a]'
                            : 'border-[#1e1f22]'
                        }`}
                      >
                        <Avatar
                          user={user}
                          isOnline={isOnline}
                          size="lg"
                          speaking={vs.speaking && !vs.muted}
                        />
                        <div className="text-xs font-medium text-[#f2f3f5] truncate max-w-full">
                          {user.username}
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px]">
                          {vs.muted && <MicOff className="w-3.5 h-3.5 text-[#f23f43]" />}
                          {vs.deafened && <HeadphoneOff className="w-3.5 h-3.5 text-[#f23f43]" />}
                          {vs.streaming && (
                            <span className="px-1.5 py-0.5 rounded bg-[#f23f43] text-white font-bold uppercase tracking-wider text-[9px]">
                              Live
                            </span>
                          )}
                          {!vs.muted && !vs.deafened && !vs.streaming && (
                            <span className="text-[#23a55a]">Ready</span>
                          )}
                        </div>
                        {vs.userId !== activeUserId &&
                          (activePerms.mute_members || activePerms.deafen_members) && (
                            <div className="flex items-center gap-1 pt-1 border-t border-[#3f4147]/40 w-full justify-center">
                              {activePerms.mute_members && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    sendEvent({
                                      type: 'voice:update',
                                      userId: vs.userId,
                                      muted: !vs.muted,
                                    })
                                  }
                                  title={vs.muted ? 'Server unmute' : 'Server mute'}
                                  className="p-1 rounded bg-[#383a40] hover:bg-[#404249] text-[#dbdee1]"
                                >
                                  {vs.muted ? (
                                    <Mic className="w-3 h-3 text-[#23a55a]" />
                                  ) : (
                                    <MicOff className="w-3 h-3 text-[#f23f43]" />
                                  )}
                                </button>
                              )}
                              {activePerms.deafen_members && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    sendEvent({
                                      type: 'voice:update',
                                      userId: vs.userId,
                                      deafened: !vs.deafened,
                                    })
                                  }
                                  title={vs.deafened ? 'Server undeafen' : 'Server deafen'}
                                  className="p-1 rounded bg-[#383a40] hover:bg-[#404249] text-[#dbdee1]"
                                >
                                  {vs.deafened ? (
                                    <Headphones className="w-3 h-3 text-[#23a55a]" />
                                  ) : (
                                    <HeadphoneOff className="w-3 h-3 text-[#f23f43]" />
                                  )}
                                </button>
                              )}
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center space-y-2">
                  <div className="w-12 h-12 rounded-2xl bg-[#2b2d31] flex items-center justify-center text-[#949ba4] mx-auto">
                    {activeChannel.type === 'stage' ? (
                      <MonitorPlay className="w-6 h-6 text-[#23a55a]" />
                    ) : (
                      <Volume2 className="w-6 h-6" />
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-[#f2f3f5]">
                    {activeChannel.type === 'stage' ? 'No active stream yet' : 'No one is in voice yet'}
                  </h3>
                  <p className="text-xs text-[#949ba4]">
                    Join muted with speaker ready. Unmute or start a high-res stream anytime.
                  </p>
                </div>
              )}
            </div>

            <footer className="px-4 py-3 bg-[#232428] border-t border-[#1e1f22] flex flex-wrap items-center justify-center gap-2.5 shrink-0">
              {inActiveStageChannel ? (
                <>
                  <button
                    type="button"
                    disabled={effectiveMuted && !activePerms.speak_voice}
                    onClick={handleToggleMute}
                    title={
                      effectiveMuted && !activePerms.speak_voice
                        ? 'Your role does not have Speak in Voice permission'
                        : undefined
                    }
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                      effectiveMuted
                        ? 'bg-[#f23f43]/20 text-[#f23f43] hover:bg-[#f23f43]/30'
                        : 'bg-[#35373c] text-[#f2f3f5] hover:bg-[#404249]'
                    }`}
                  >
                    {effectiveMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    {effectiveMuted ? 'Unmute Mic' : 'Mute Mic'}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleDeafen}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors ${
                      effectiveDeafened
                        ? 'bg-[#f23f43]/20 text-[#f23f43] hover:bg-[#f23f43]/30'
                        : 'bg-[#35373c] text-[#f2f3f5] hover:bg-[#404249]'
                    }`}
                  >
                    {effectiveDeafened ? (
                      <HeadphoneOff className="w-4 h-4" />
                    ) : (
                      <Headphones className="w-4 h-4" />
                    )}
                    {effectiveDeafened ? 'Undeafen' : 'Deafen'}
                  </button>
                  {!isSharingScreen && activePerms.stream_video && (
                    <select
                      value={selectedStagePreset.id}
                      onChange={(e) => setStagePresetId(e.target.value)}
                      className="px-2.5 py-2 rounded-lg bg-[#1e1f22] border border-[#35373c] text-xs text-[#dbdee1] outline-none"
                    >
                      {allowedStagePresets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={!isSharingScreen && !activePerms.stream_video}
                    onClick={() =>
                      isSharingScreen ? stopScreenShare() : handleStartStageShare(selectedStagePreset)
                    }
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                      isSharingScreen
                        ? 'bg-[#f23f43] text-white hover:bg-[#da373c]'
                        : 'bg-[#5865f2] text-white hover:bg-[#4752c4]'
                    }`}
                  >
                    {isSharingScreen ? (
                      <>
                        <MonitorX className="w-4 h-4" />
                        Stop Stream
                      </>
                    ) : (
                      <>
                        <MonitorUp className="w-4 h-4" />
                        Share Screen
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={leaveCall}
                    className="px-3.5 py-2 rounded-lg bg-[#f23f43] hover:bg-[#da373c] text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <PhoneOff className="w-4 h-4" />
                    Disconnect
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!activePerms.connect_voice}
                  onClick={() => handleJoinVoiceChannel(activeChannel.id)}
                  title={
                    !activePerms.connect_voice
                      ? 'Your role does not have Connect to Voice permission'
                      : undefined
                  }
                  className="px-5 py-2.5 rounded-lg bg-[#23a55a] hover:bg-[#1e8f4d] disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-2"
                >
                  <PhoneCall className="w-4 h-4" />
                  Join {activeChannel.type === 'stage' ? 'Stage' : 'Voice'} (Muted)
                </button>
              )}
            </footer>
          </main>

          <MemberList
            server={activeServer}
            users={snapshot.users}
            onlineUserIds={snapshot.onlineUserIds}
            onClickMember={(uid) => setInspectedUserId(uid)}
          />
        </>
      ) : activeServer && activeChannel ? (
        <>
          <ChatArea
            channelId={activeChannel.id}
            channelName={activeChannel.name}
            channelTopic={activeChannel.topic}
            announcement={activeServer.announcement}
            isHidden={Boolean(activeChannel.hidden)}
            messages={snapshot.messages[activeChannel.id] || []}
            users={snapshot.users}
            mentionableUsers={activeServer.members
              .map((m) => snapshot.users[m.userId])
              .filter((u): u is NonNullable<typeof u> => !!u)}
            roles={activeServer.roles}
            memberRoleMap={memberRoleMap}
            currentUserId={activeUserId}
            connected={connected}
            canSendMessages={activePerms.send_messages}
            canAttachMedia={activePerms.attach_media}
            canSendVoiceMessages={activePerms.send_voice_messages}
            canMentionEveryone={activePerms.mention_everyone}
            canEditAnyMessage={activePerms.edit_any_message}
            canDeleteAnyMessage={activePerms.delete_any_message}
            canPinMessages={activePerms.pin_messages}
            onSendMessage={(content, replyToId, attachments) => {
              sendEvent({
                type: 'message:send',
                id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                channelId: activeChannel.id,
                authorId: activeUserId,
                content,
                replyToId,
                attachments,
              });
            }}
            onEditMessage={(messageId, content) =>
              sendEvent({ type: 'message:edit', channelId: activeChannel.id, messageId, content })
            }
            onDeleteMessage={(messageId) =>
              sendEvent({ type: 'message:delete', channelId: activeChannel.id, messageId })
            }
            onReactMessage={(messageId, emoji) =>
              sendEvent({
                type: 'message:react',
                channelId: activeChannel.id,
                messageId,
                emoji,
                userId: activeUserId,
              })
            }
            onTogglePin={(messageId, pinned) =>
              sendEvent({ type: 'message:pin', channelId: activeChannel.id, messageId, pinned })
            }
            onClickAuthor={(uid) => setInspectedUserId(uid)}
            onOpenMobileNav={() => setMobilePanel('nav')}
          />

          {/* Column 4: Server Member List */}
          <MemberList
            server={activeServer}
            users={snapshot.users}
            onlineUserIds={snapshot.onlineUserIds}
            onClickMember={(uid) => setInspectedUserId(uid)}
          />
        </>
      ) : (
        <main className="flex-1 bg-[#313338] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#2b2d31] flex items-center justify-center text-[#949ba4] mb-4">
            <ServerIcon className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-[#f2f3f5]">
            No servers yet. Click + to create or join one.
          </h2>
          <p className="text-xs text-[#949ba4] mt-1.5 max-w-sm">
            Start fresh with your own server, or open Direct Messages to create a lightweight Group Chat.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
            <button
              type="button"
              onClick={() => setShowCreateJoin(true)}
              className="px-4 py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              Create or Join Server
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('home');
                setShowCreateGroup(true);
              }}
              className="px-4 py-2 rounded bg-[#383a40] hover:bg-[#404249] text-[#dbdee1] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <MessageSquare className="w-4 h-4 shrink-0" />
              New Group Chat
            </button>
          </div>
        </main>
      )}
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      {currentUser && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden shrink-0 bg-[#1e1f22] border-t border-[#2b2d31] px-2 pt-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-1 select-none"
        >
          <button
            type="button"
            onClick={() => {
              setActiveView('server');
              setMobilePanel('nav');
            }}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
              mobilePanel === 'nav' && activeView === 'server'
                ? 'text-white bg-[#2b2d31]'
                : 'text-[#949ba4] active:text-white'
            }`}
          >
            <ServerIcon className="w-4 h-4" />
            <span>Servers</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('home');
              setMobilePanel('nav');
            }}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
              mobilePanel === 'nav' && activeView === 'home'
                ? 'text-white bg-[#2b2d31]'
                : 'text-[#949ba4] active:text-white'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>DMs</span>
          </button>

          <button
            type="button"
            onClick={() => setMobilePanel('chat')}
            className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
              mobilePanel === 'chat'
                ? 'text-white bg-[#2b2d31]'
                : 'text-[#949ba4] active:text-white'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>Active</span>
          </button>

          {(myVoiceState || joinedChannelId) && (
            <>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={effectiveMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`p-2.5 rounded-lg shrink-0 transition-colors ${
                  effectiveMuted
                    ? 'bg-[#f23f43]/20 text-[#f23f43]'
                    : 'bg-[#23a55a]/20 text-[#23a55a]'
                }`}
              >
                {effectiveMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleToggleDeafen}
                aria-label={effectiveDeafened ? 'Undeafen speaker' : 'Deafen speaker'}
                className={`p-2.5 rounded-lg shrink-0 transition-colors ${
                  effectiveDeafened
                    ? 'bg-[#f23f43]/20 text-[#f23f43]'
                    : 'bg-[#2b2d31] text-[#dbdee1]'
                }`}
              >
                {effectiveDeafened ? (
                  <HeadphoneOff className="w-4 h-4" />
                ) : (
                  <Headphones className="w-4 h-4" />
                )}
              </button>
            </>
          )}
        </nav>
      )}

      {/* First-Launch Local Username Prompt (no auth/passwords) */}
      {!currentUser && (
        <WelcomeProfileModal
          savedUsers={savedUsers}
          onSwitchAccount={switchAccount}
          onCreateProfile={(username, avatarColor) => createAccount(username, avatarColor)}
        />
      )}

      {/* Profile & Instant Account Switcher Popover */}
      {showProfilePopover && currentUser && (
        <UserProfilePopover
          currentUser={currentUser}
          users={snapshot.users}
          savedAccountIds={savedAccountIds}
          onClose={() => setShowProfilePopover(false)}
          onUpdateProfile={(patch) =>
            sendEvent({ type: 'profile:update', userId: activeUserId, patch })
          }
          onSwitchAccount={switchAccount}
          onCreateAccount={createAccount}
          onOpenAccountSettings={() => {
            setShowProfilePopover(false);
            setShowAccountSettings(true);
          }}
          onSignOut={() => {
            setShowProfilePopover(false);
            setShowAccountSettings(false);
            setShowServerSettings(false);
            leaveCall();
            signOut();
          }}
        />
      )}

      {/* Full Account Settings Modal */}
      {showAccountSettings && currentUser && (
        <AccountSettingsModal
          currentUser={currentUser}
          users={snapshot.users}
          savedAccountIds={savedAccountIds}
          onClose={() => setShowAccountSettings(false)}
          onUpdateProfile={(patch) =>
            sendEvent({ type: 'profile:update', userId: activeUserId, patch })
          }
          onSwitchAccount={(uid) => {
            leaveCall();
            switchAccount(uid);
          }}
          onCreateAccount={(name, color) => {
            leaveCall();
            createAccount(name, color);
          }}
          onSignOut={() => {
            setShowAccountSettings(false);
            setShowServerSettings(false);
            leaveCall();
            signOut();
          }}
        />
      )}

      {/* Server Settings Modal */}
      {showServerSettings && activeServer && (
        <ServerSettingsModal
          server={activeServer}
          users={snapshot.users}
          onlineUserIds={snapshot.onlineUserIds}
          currentUserId={activeUserId}
          onClose={() => setShowServerSettings(false)}
          onUpdateServer={(patch) =>
            sendEvent({ type: 'server:update', serverId: activeServer.id, patch })
          }
          onRegenerateInvite={() =>
            sendEvent({ type: 'invite:regenerate', serverId: activeServer.id })
          }
          onLeaveServer={() => {
            if (myVoiceState && activeServer.channels.some((c) => c.id === myVoiceState.channelId)) {
              leaveCall();
            }
            sendEvent({ type: 'server:leave', serverId: activeServer.id, userId: activeUserId });
          }}
          onDeleteServer={() => {
            if (myVoiceState && activeServer.channels.some((c) => c.id === myVoiceState.channelId)) {
              leaveCall();
            }
            sendEvent({ type: 'server:delete', serverId: activeServer.id });
          }}
          onCreateCategory={(name, parentId) =>
            sendEvent({ type: 'category:create', serverId: activeServer.id, name, parentId })
          }
          onUpdateCategory={(categoryId, patch) =>
            sendEvent({ type: 'category:update', serverId: activeServer.id, categoryId, patch })
          }
          onDeleteCategory={(categoryId) =>
            sendEvent({ type: 'category:delete', serverId: activeServer.id, categoryId })
          }
          onUpdateChannel={(channelId, patch) =>
            sendEvent({ type: 'channel:update', serverId: activeServer.id, channelId, patch })
          }
          onReorderChannels={(categoryId, orderedChannelIds) =>
            sendEvent({
              type: 'channel:reorder',
              serverId: activeServer.id,
              categoryId,
              orderedChannelIds,
            })
          }
          onDeleteChannel={(channelId) =>
            sendEvent({ type: 'channel:delete', serverId: activeServer.id, channelId })
          }
          onCreateRole={(name, color, hoist, permissions) =>
            sendEvent({
              type: 'role:create',
              serverId: activeServer.id,
              name,
              color,
              hoist,
              permissions,
            })
          }
          onUpdateRole={(roleId, name, color, hoist, permissions) =>
            sendEvent({
              type: 'role:update',
              serverId: activeServer.id,
              roleId,
              name,
              color,
              hoist,
              permissions,
            })
          }
          onDeleteRole={(roleId) =>
            sendEvent({ type: 'role:delete', serverId: activeServer.id, roleId })
          }
          onSetMemberRoles={(userId, roleIds) =>
            sendEvent({ type: 'member:setRoles', serverId: activeServer.id, userId, roleIds })
          }
          onKickMember={(userId) =>
            sendEvent({ type: 'member:kick', serverId: activeServer.id, userId })
          }
        />
      )}

      {/* Create / Join Server Modal */}
      {showCreateJoin && currentUser && (
        <CreateJoinServerModal
          onClose={() => setShowCreateJoin(false)}
          onCreateServer={(name, iconColor) => {
            sendEvent({ type: 'server:create', name, iconColor, ownerId: activeUserId });
            setActiveView('server');
          }}
          onJoinServer={(serverId) => {
            sendEvent({ type: 'server:join', serverId, userId: activeUserId });
            setActiveView('server');
          }}
        />
      )}

      {/* Create Group Chat Modal */}
      {showCreateGroup && currentUser && (
        <CreateGroupModal
          users={snapshot.users}
          currentUserId={activeUserId}
          onClose={() => setShowCreateGroup(false)}
          onCreateGroup={(name, participantIdentifiers) => {
            sendEvent({
              type: 'dm:create',
              creatorId: activeUserId,
              participantIds: participantIdentifiers,
              name,
              isGroup: true,
            });
            setActiveView('home');
          }}
        />
      )}

      {/* Add Members Modal for Group DMs */}
      {showAddGroupMembers && activeDm && activeDm.isGroup && (
        <AddGroupMembersModal
          dm={activeDm}
          users={snapshot.users}
          onlineUserIds={snapshot.onlineUserIds}
          onClose={() => setShowAddGroupMembers(false)}
          onAddMembers={(targets) =>
            sendEvent({ type: 'dm:addMembers', dmId: activeDm.id, targets })
          }
        />
      )}

      {/* Minimal Group Settings Modal (Rename, Manage Members, Avatar only) */}
      {showGroupSettings && activeDm && activeDm.isGroup && (
        <GroupSettingsModal
          dm={activeDm}
          users={snapshot.users}
          onlineUserIds={snapshot.onlineUserIds}
          currentUserId={activeUserId}
          onClose={() => setShowGroupSettings(false)}
          onUpdateGroup={(patch) =>
            sendEvent({ type: 'dm:update', dmId: activeDm.id, patch })
          }
          onAddMembers={(targets) =>
            sendEvent({ type: 'dm:addMembers', dmId: activeDm.id, targets })
          }
          onRemoveMember={(userId) =>
            sendEvent({ type: 'dm:removeMember', dmId: activeDm.id, userId })
          }
        />
      )}

      {/* Member Quick Profile Card */}
      {inspectedUser && currentUser && (
        <MemberProfileCard
          user={inspectedUser}
          isOnline={
            snapshot.onlineUserIds.includes(inspectedUser.id) &&
            inspectedUser.status !== 'invisible'
          }
          isSelf={inspectedUser.id === activeUserId}
          server={activeView === 'server' ? activeServer : undefined}
          onClose={() => setInspectedUserId(null)}
          onStartDm={handleStartDm}
          onSetMemberRoles={
            activeServer && activePerms.assign_roles
              ? (userId, roleIds) =>
                  sendEvent({ type: 'member:setRoles', serverId: activeServer.id, userId, roleIds })
              : undefined
          }
        />
      )}

      {/* Incoming Group / DM Call Banner */}
      {incomingCall && (
        <div className="fixed top-3 right-3 left-3 sm:left-auto sm:top-4 sm:right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-lg bg-[#111214] border border-[#23a55a]/60 shadow-2xl">
          <PhoneCall className="w-4 h-4 text-[#23a55a] shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[#f2f3f5] truncate">
              {incomingCall.dm.isGroup ? incomingCall.dm.name || 'Group Chat' : 'Direct Call'}
            </div>
            <div className="text-[11px] text-[#949ba4]">
              {incomingCall.call.participantIds.length} in voice call
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveView('home');
              setActiveHomeTab(incomingCall.dm.id);
              setMobilePanel('chat');
              handleStartOrJoinCall(incomingCall.dm.id);
            }}
            className="px-3 py-1.5 rounded bg-[#23a55a] hover:bg-[#1e8f4d] text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            Join
          </button>
        </div>
      )}

      {/* Transient Error Toast */}
      {errorToast && (
        <div className="fixed bottom-16 md:bottom-4 right-3 left-3 sm:left-auto sm:right-4 z-50 flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#f23f43] text-white text-sm shadow-xl">
          <span>{errorToast}</span>
          <button type="button" onClick={clearError} className="hover:opacity-80 shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
