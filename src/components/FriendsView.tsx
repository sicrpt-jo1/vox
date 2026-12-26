import { useState } from 'react';
import { ChevronLeft, MessageSquare, UserMinus, UserPlus, Users } from 'lucide-react';
import type { UserProfile } from '../shared/types.ts';
import { Avatar, getStatusLabel } from './Avatar.tsx';

interface FriendsViewProps {
  users: Record<string, UserProfile>;
  currentUser: UserProfile;
  friendIds: string[];
  onlineUserIds: string[];
  onStartDm: (peerId: string) => void;
  onOpenCreateGroup: () => void;
  onAddFriend: (usernameOrId: string) => void;
  onRemoveFriend: (friendId: string) => void;
  onOpenMobileNav?: () => void;
}

export function FriendsView({
  users,
  currentUser,
  friendIds,
  onlineUserIds,
  onStartDm,
  onOpenCreateGroup,
  onAddFriend,
  onRemoveFriend,
  onOpenMobileNav,
}: FriendsViewProps) {
  const [tab, setTab] = useState<'online' | 'all' | 'add'>('online');
  const [addInput, setAddInput] = useState('');

  const allFriends = friendIds.map((id) => users[id]).filter((u): u is UserProfile => !!u);
  const onlineFriends = allFriends.filter(
    (u) => onlineUserIds.includes(u.id) && u.status !== 'invisible'
  );
  const displayed = tab === 'online' ? onlineFriends : allFriends;

  const nonFriends = Object.values(users).filter(
    (u) => u.id !== currentUser.id && !friendIds.includes(u.id)
  );

  return (
    <main className="flex-1 min-w-0 bg-[#313338] flex flex-col h-full">
      {/* Top Bar */}
      <header className="h-12 px-2.5 md:px-4 flex items-center justify-between gap-2 md:gap-4 border-b border-[#1f2023] shrink-0">
        <div className="flex items-center gap-2 md:gap-4 min-w-0 overflow-x-auto scrollbar-thin">
          {onOpenMobileNav && (
            <button
              type="button"
              onClick={onOpenMobileNav}
              aria-label="Open navigation"
              className="md:hidden p-1.5 -ml-1 rounded-md text-[#b5bac1] hover:text-white active:bg-[#35373c] shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <div className="flex items-center gap-1.5 md:gap-2 text-[15px] font-semibold text-[#f2f3f5] whitespace-nowrap shrink-0">
            <Users className="w-5 h-5 text-[#80848e]" />
            <span>Friends</span>
          </div>
          <span className="hidden sm:inline-block w-[1px] h-4 bg-[#3f4147] shrink-0" />
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setTab('online')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'online'
                  ? 'bg-[#404249] text-white'
                  : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
              }`}
            >
              Online
            </button>
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'all'
                  ? 'bg-[#404249] text-white'
                  : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setTab('add')}
              className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'add'
                  ? 'bg-[#23a55a]/20 text-[#23a55a]'
                  : 'bg-[#23a55a] text-white hover:bg-[#1e8f4d]'
              }`}
            >
              Add Friend
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCreateGroup}
          className="px-2.5 md:px-3 py-1.5 rounded bg-[#383a40] hover:bg-[#404249] text-xs font-medium text-[#dbdee1] transition-colors whitespace-nowrap shrink-0"
        >
          <span className="hidden sm:inline">New Group Chat</span>
          <span className="sm:hidden">+ Group</span>
        </button>
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 max-w-3xl w-full">
        {tab === 'add' ? (
          <div className="space-y-6">
            <div>
              <h2 className="text-base font-semibold text-[#f2f3f5]">Add Friend</h2>
              <p className="text-xs text-[#949ba4] mt-1">
                Enter any username or local profile ID directly—no invite approval or CAPTCHA required.
              </p>
              <div className="mt-3 flex items-center gap-2 bg-[#1e1f22] p-2 rounded-lg border border-[#3f4147]">
                <input
                  type="text"
                  value={addInput}
                  onChange={(e) => setAddInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && addInput.trim()) {
                      onAddFriend(addInput.trim());
                      setAddInput('');
                    }
                  }}
                  placeholder="Enter username or profile ID"
                  className="flex-1 bg-transparent px-2 text-base md:text-sm text-[#f2f3f5] outline-none"
                />
                <button
                  type="button"
                  disabled={!addInput.trim()}
                  onClick={() => {
                    onAddFriend(addInput.trim());
                    setAddInput('');
                  }}
                  className="px-3.5 py-1.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium disabled:opacity-40"
                >
                  Send Add
                </button>
              </div>
            </div>

            {nonFriends.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                  Known Local Profiles
                </div>
                <div className="divide-y divide-[#3f4147]/50 border-t border-b border-[#3f4147]/50">
                  {nonFriends.map((u) => (
                    <div key={u.id} className="flex items-center justify-between py-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar user={u} size="md" showStatus isOnline={onlineUserIds.includes(u.id)} statusBorderColor="#313338" />
                        <div>
                          <div className="text-sm font-medium text-[#f2f3f5]">{u.username}</div>
                          <div className="text-xs text-[#949ba4] font-mono">{u.id}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddFriend(u.id)}
                        className="px-2.5 py-1.5 rounded bg-[#383a40] hover:bg-[#404249] text-xs font-medium text-[#dbdee1] flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] pb-2 border-b border-[#3f4147]/60 tabular-nums">
              {tab === 'online' ? 'Online' : 'All Friends'} — {displayed.length}
            </div>

            {displayed.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#949ba4]">
                {tab === 'online'
                  ? 'No friends are currently online.'
                  : 'Your friends list is empty. Add a profile from the Add Friend tab.'}
              </div>
            ) : (
              <div className="divide-y divide-[#3f4147]/50">
                {displayed.map((f) => {
                  const isOnline = onlineUserIds.includes(f.id) && f.status !== 'invisible';
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between py-3 px-2 -mx-2 rounded hover:bg-[#35373c]/60 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          user={f}
                          size="lg"
                          showStatus
                          isOnline={isOnline}
                          statusBorderColor="#313338"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#f2f3f5] truncate">
                            {f.username}
                          </div>
                          <div className="text-xs text-[#949ba4] truncate">
                            {f.customStatus || getStatusLabel(f.status, isOnline)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onStartDm(f.id)}
                          title="Message"
                          className="p-2 rounded-full bg-[#2b2d31] hover:bg-[#1e1f22] text-[#b5bac1] hover:text-white transition-colors"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFriend(f.id)}
                          title="Remove friend"
                          className="p-2 rounded-full bg-[#2b2d31] hover:bg-[#1e1f22] text-[#b5bac1] hover:text-[#f23f43] transition-colors"
                        >
                          <UserMinus className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
