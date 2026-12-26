import { useState } from 'react';
import { Crown, History, LogOut, PhoneCall, Settings, UserMinus, UserPlus } from 'lucide-react';
import type {
  ActiveCall,
  DirectMessageChannel,
  GroupActivityEntry,
  UserProfile,
  VoiceParticipant,
} from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

interface GroupMemberSidebarProps {
  dm: DirectMessageChannel;
  users: Record<string, UserProfile>;
  onlineUserIds: string[];
  activeCall?: ActiveCall;
  voiceStates: Record<string, VoiceParticipant>;
  currentUserId: string;
  onOpenAddMembers: () => void;
  onOpenGroupSettings: () => void;
  onRemoveMember: (userId: string) => void;
  onTransferOwnership: (newOwnerId: string) => void;
  onLeaveGroup: () => void;
  onClickMember: (userId: string) => void;
}

function formatActivity(entry: GroupActivityEntry, users: Record<string, UserProfile>): string {
  const actor = users[entry.actorId]?.username || 'Someone';
  switch (entry.action) {
    case 'member:added':
      return `${actor} added ${entry.target}`;
    case 'member:removed':
      return `${actor} removed ${entry.target}`;
    case 'member:left':
      return `${entry.target} left the group`;
    case 'owner:transferred':
      return `${actor} made ${entry.target} owner`;
    case 'group:updated':
      return `${actor} updated ${entry.target}`;
  }
}

export function GroupMemberSidebar({
  dm,
  users,
  onlineUserIds,
  activeCall,
  voiceStates,
  currentUserId,
  onOpenAddMembers,
  onOpenGroupSettings,
  onRemoveMember,
  onTransferOwnership,
  onLeaveGroup,
  onClickMember,
}: GroupMemberSidebarProps) {
  const [showActivity, setShowActivity] = useState(true);

  const members = dm.participantIds
    .map((id) => users[id])
    .filter((u): u is UserProfile => !!u);

  const onlineMembers = members.filter(
    (u) => onlineUserIds.includes(u.id) && u.status !== 'invisible'
  );
  const offlineMembers = members.filter(
    (u) => !onlineUserIds.includes(u.id) || u.status === 'invisible'
  );

  const ownerId = dm.ownerId || dm.participantIds[0];
  const isOwner = ownerId === currentUserId;
  const activityLogs = dm.activityLogs || [];

  const renderRow = (u: UserProfile, isOffline: boolean) => {
    const inCall = !!activeCall?.participantIds.includes(u.id);
    const speaking = inCall && !!voiceStates[u.id]?.speaking;
    const memberIsOwner = u.id === ownerId;

    return (
      <div
        key={u.id}
        className={`group flex items-center gap-1.5 px-2 py-1.5 rounded hover:bg-[#35373c] transition-colors ${
          isOffline && !inCall ? 'opacity-55 hover:opacity-85' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => onClickMember(u.id)}
          className="flex items-center gap-2 min-w-0 flex-1 text-left"
        >
          <Avatar
            user={u}
            size="sm"
            showStatus
            speaking={speaking}
            isOnline={!isOffline}
            statusBorderColor="#2b2d31"
          />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-sm font-medium text-[#dbdee1] truncate flex items-center gap-1">
              <span className="truncate">{u.username}</span>
              {memberIsOwner && (
                <Crown className="w-3 h-3 text-[#f0b232] shrink-0" aria-label="Group owner" />
              )}
              {u.id === currentUserId && (
                <span className="text-[10px] text-[#949ba4] shrink-0">(you)</span>
              )}
            </div>
            {inCall ? (
              <div className="text-[11px] text-[#23a55a] flex items-center gap-1">
                <PhoneCall className="w-2.5 h-2.5 shrink-0" />
                In call
              </div>
            ) : !isOffline && u.customStatus ? (
              <div className="text-[11px] text-[#949ba4] truncate">{u.customStatus}</div>
            ) : null}
          </div>
        </button>

        {u.id !== currentUserId && (
          <div className="opacity-0 group-hover:opacity-100 flex items-center shrink-0 transition-opacity">
            {isOwner && (
              <button
                type="button"
                onClick={() => onTransferOwnership(u.id)}
                title={`Transfer ownership to ${u.username}`}
                className="p-1 rounded text-[#949ba4] hover:text-[#f0b232]"
              >
                <Crown className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onRemoveMember(u.id)}
              title={`Remove ${u.username} from group`}
              className="p-1 rounded text-[#949ba4] hover:text-[#f23f43]"
            >
              <UserMinus className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="hidden lg:flex w-[240px] shrink-0 bg-[#2b2d31] border-l border-[#1f2023] flex-col h-full select-none">
      {/* Header + Add Members Button */}
      <div className="p-3 border-b border-[#1f2023] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] tabular-nums">
            Group Members — {members.length}
          </div>
          <button
            type="button"
            onClick={onOpenGroupSettings}
            title="Group Settings"
            className="p-1 rounded text-[#949ba4] hover:text-[#f2f3f5] hover:bg-[#35373c] transition-colors"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={onOpenAddMembers}
          className="w-full py-1.5 px-3 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
        >
          <UserPlus className="w-3.5 h-3.5" />
          + Add Members
        </button>
      </div>

      {/* Member list */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-2 py-3 space-y-4">
        {onlineMembers.length > 0 && (
          <div className="space-y-0.5">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] tabular-nums">
              Online — {onlineMembers.length}
            </div>
            {onlineMembers.map((u) => renderRow(u, false))}
          </div>
        )}

        {offlineMembers.length > 0 && (
          <div className="space-y-0.5">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] tabular-nums">
              Offline — {offlineMembers.length}
            </div>
            {offlineMembers.map((u) => renderRow(u, true))}
          </div>
        )}

        {/* Group membership activity log */}
        {activityLogs.length > 0 && (
          <div className="pt-2 border-t border-[#3f4147]/40 space-y-1.5 px-1">
            <button
              type="button"
              onClick={() => setShowActivity((prev) => !prev)}
              className="w-full flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] hover:text-[#dbdee1] px-1"
            >
              <span className="inline-flex items-center gap-1">
                <History className="w-3 h-3" />
                Activity ({activityLogs.length})
              </span>
              <span className="text-[10px]">{showActivity ? 'Hide' : 'Show'}</span>
            </button>
            {showActivity && (
              <div className="space-y-1 max-h-36 overflow-y-auto scrollbar-thin px-1">
                {activityLogs.slice(0, 12).map((entry) => (
                  <div key={entry.id} className="text-[11px] text-[#949ba4] leading-snug">
                    {formatActivity(entry, users)}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Leave group footer */}
      <div className="p-3 border-t border-[#1f2023] shrink-0">
        <button
          type="button"
          onClick={onLeaveGroup}
          className="w-full py-1.5 px-3 rounded bg-[#232428] hover:bg-[#f23f43]/15 text-[#f23f43] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Leave Group
        </button>
      </div>
    </aside>
  );
}
