import { useEffect, useState } from 'react';
import { Check, LogOut, Plus, RefreshCw, Settings, X } from 'lucide-react';
import type { UserProfile, UserStatus } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

interface UserProfilePopoverProps {
  currentUser: UserProfile;
  users: Record<string, UserProfile>;
  savedAccountIds: string[];
  onClose: () => void;
  onUpdateProfile: (patch: Partial<Pick<UserProfile, 'username' | 'avatarColor' | 'status' | 'customStatus' | 'bio'>>) => void;
  onSwitchAccount: (userId: string) => void;
  onCreateAccount: (username: string, avatarColor: string) => void;
  onOpenAccountSettings?: () => void;
  onSignOut?: () => void;
}

const STATUS_OPTIONS: { value: UserStatus; label: string; color: string; desc: string }[] = [
  { value: 'online', label: 'Online', color: '#23a55a', desc: 'Visible in active member groups' },
  { value: 'idle', label: 'Idle', color: '#f0b232', desc: 'Shown as away' },
  { value: 'dnd', label: 'Do Not Disturb', color: '#f23f43', desc: 'Quiet status indicator' },
  { value: 'invisible', label: 'Invisible', color: '#80848e', desc: 'Appear offline to peers' },
];

const AVATAR_COLORS = ['#5865f2', '#e67e22', '#23a55a', '#3498db', '#e91e63', '#1abc9c', '#9b59b6'];

export function UserProfilePopover({
  currentUser,
  users,
  savedAccountIds,
  onClose,
  onUpdateProfile,
  onSwitchAccount,
  onCreateAccount,
  onOpenAccountSettings,
  onSignOut,
}: UserProfilePopoverProps) {
  const [tab, setTab] = useState<'profile' | 'switch'>('profile');
  const [username, setUsername] = useState(currentUser.username);
  const [customStatus, setCustomStatus] = useState(currentUser.customStatus);
  const [bio, setBio] = useState(currentUser.bio);
  const [avatarColor, setAvatarColor] = useState(currentUser.avatarColor);
  const [newAccName, setNewAccName] = useState('');
  const [newAccColor, setNewAccColor] = useState(AVATAR_COLORS[0]);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setUsername(currentUser.username);
    setCustomStatus(currentUser.customStatus);
    setBio(currentUser.bio);
    setAvatarColor(currentUser.avatarColor);
  }, [currentUser.id, currentUser.username, currentUser.customStatus, currentUser.bio, currentUser.avatarColor]);

  const handleSave = () => {
    onUpdateProfile({
      username: username.trim() || currentUser.username,
      customStatus: customStatus.trim(),
      bio: bio.trim(),
      avatarColor,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const handleCreateAccount = () => {
    if (!newAccName.trim()) return;
    onCreateAccount(newAccName.trim(), newAccColor);
    setNewAccName('');
    onClose();
  };

  const switchCandidates = savedAccountIds
    .map((id) => users[id])
    .filter((u): u is UserProfile => !!u);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-start p-4 pl-[78px] pb-14 bg-black/50" onClick={onClose}>
      <div
        className="w-[340px] max-w-[calc(100vw-96px)] rounded-lg bg-[#111214] border border-[#2b2d31] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top banner */}
        <div
          className="h-14 relative flex items-start justify-end p-2"
          style={{ backgroundColor: avatarColor || '#5865f2' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded bg-black/30 hover:bg-black/50 text-white"
            aria-label="Close profile popover"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Avatar + identity */}
        <div className="px-4 -mt-8 flex items-end justify-between gap-2 pb-3 border-b border-[#2b2d31]">
          <div className="ring-4 ring-[#111214] rounded-full">
            <Avatar
              user={{ ...currentUser, avatarColor, username }}
              size="xl"
              showStatus
              isOnline={currentUser.status !== 'invisible'}
              statusBorderColor="#111214"
            />
          </div>
          <div className="text-right text-[11px] font-mono text-[#949ba4]">
            ID: {currentUser.id}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 p-2 bg-[#1e1f22] border-b border-[#2b2d31]">
          <button
            type="button"
            onClick={() => setTab('profile')}
            className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
              tab === 'profile' ? 'bg-[#35373c] text-white' : 'text-[#949ba4] hover:text-[#dbdee1]'
            }`}
          >
            Profile & Status
          </button>
          <button
            type="button"
            onClick={() => setTab('switch')}
            className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors flex items-center justify-center gap-1.5 ${
              tab === 'switch' ? 'bg-[#35373c] text-white' : 'text-[#949ba4] hover:text-[#dbdee1]'
            }`}
          >
            <RefreshCw className="w-3 h-3" />
            Switch Account
          </button>
        </div>

        {tab === 'profile' ? (
          <div className="p-4 space-y-3 max-h-[420px] overflow-y-auto scrollbar-thin">
            {/* Status selector */}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                Presence Status
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateProfile({ status: opt.value })}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded text-xs font-medium transition-colors text-left ${
                      currentUser.status === opt.value
                        ? 'bg-[#35373c] text-white ring-1 ring-[#5865f2]'
                        : 'bg-[#1e1f22] text-[#dbdee1] hover:bg-[#2b2d31]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: opt.color }}
                    />
                    <span className="truncate">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                Custom Status
              </label>
              <input
                type="text"
                value={customStatus}
                onChange={(e) => setCustomStatus(e.target.value)}
                placeholder="What are you working on?"
                className="w-full px-2.5 py-1.5 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                Bio
              </label>
              <textarea
                rows={2}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2] resize-none"
              />
            </div>

            {!currentUser.avatarUrl && (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                  Avatar Color
                </label>
                <div className="flex items-center gap-2">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setAvatarColor(c)}
                      className={`w-6 h-6 rounded-full transition-transform ${
                        avatarColor === c ? 'ring-2 ring-white scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleSave}
              className="w-full py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
            >
              {savedNotice ? (
                <>
                  <Check className="w-4 h-4" />
                  Saved
                </>
              ) : (
                'Save Profile'
              )}
            </button>

            <div className="flex items-center gap-2 pt-2 border-t border-[#2b2d31]">
              {onOpenAccountSettings && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAccountSettings();
                  }}
                  className="flex-1 py-1.5 px-2.5 rounded bg-[#232428] hover:bg-[#35373c] text-xs font-medium text-[#dbdee1] flex items-center justify-center gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5" />
                  Account Settings
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="py-1.5 px-2.5 rounded bg-[#232428] hover:bg-[#f23f43]/15 text-xs font-medium text-[#f23f43] flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-3 max-h-[420px] overflow-y-auto scrollbar-thin">
            <p className="text-xs text-[#949ba4]">
              Switch instantly between local profile IDs without logging out or entering credentials.
            </p>

            <div className="space-y-1.5">
              {switchCandidates.map((acc) => {
                const isActive = acc.id === currentUser.id;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      onSwitchAccount(acc.id);
                      onClose();
                    }}
                    className={`w-full flex items-center gap-2.5 p-2 rounded transition-colors ${
                      isActive
                        ? 'bg-[#35373c] text-white'
                        : 'bg-[#1e1f22] text-[#dbdee1] hover:bg-[#2b2d31]'
                    }`}
                  >
                    <Avatar user={acc} size="sm" showStatus isOnline={acc.status !== 'invisible'} statusBorderColor={isActive ? '#35373c' : '#1e1f22'} />
                    <div className="min-w-0 flex-1 text-left">
                      <div className="text-sm font-medium truncate">{acc.username}</div>
                      <div className="text-[11px] text-[#949ba4] font-mono truncate">{acc.id}</div>
                    </div>
                    {isActive && <Check className="w-4 h-4 text-[#23a55a] shrink-0" />}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#2b2d31] space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                Add Local Profile
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateAccount()}
                  placeholder="Choose a username"
                  className="flex-1 px-2.5 py-1.5 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                />
                <button
                  type="button"
                  onClick={handleCreateAccount}
                  className="px-3 py-1.5 rounded bg-[#23a55a] hover:bg-[#1e8f4d] text-white text-xs font-medium flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewAccColor(c)}
                    className={`w-5 h-5 rounded-full ${newAccColor === c ? 'ring-2 ring-white' : ''}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
