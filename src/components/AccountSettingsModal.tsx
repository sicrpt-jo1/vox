import { useEffect, useRef, useState } from 'react';
import { Check, LogOut, Plus, RefreshCw, Upload, X } from 'lucide-react';
import type { UserProfile, UserStatus } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

interface AccountSettingsModalProps {
  currentUser: UserProfile;
  users: Record<string, UserProfile>;
  savedAccountIds: string[];
  onClose: () => void;
  onUpdateProfile: (
    patch: Partial<
      Pick<UserProfile, 'username' | 'avatarUrl' | 'avatarColor' | 'status' | 'customStatus' | 'bio'>
    >
  ) => void;
  onSwitchAccount: (userId: string) => void;
  onCreateAccount: (username: string, avatarColor: string) => void;
  onSignOut: () => void;
}

const STATUS_OPTIONS: { value: UserStatus; label: string; color: string }[] = [
  { value: 'online', label: 'Online', color: '#23a55a' },
  { value: 'idle', label: 'Idle', color: '#f0b232' },
  { value: 'dnd', label: 'Do Not Disturb', color: '#f23f43' },
  { value: 'invisible', label: 'Invisible', color: '#80848e' },
];

const AVATAR_COLORS = ['#5865f2', '#e67e22', '#23a55a', '#3498db', '#e91e63', '#1abc9c', '#9b59b6'];

export function AccountSettingsModal({
  currentUser,
  users,
  savedAccountIds,
  onClose,
  onUpdateProfile,
  onSwitchAccount,
  onCreateAccount,
  onSignOut,
}: AccountSettingsModalProps) {
  const [tab, setTab] = useState<'account' | 'switch'>('account');
  const [username, setUsername] = useState(currentUser.username);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl || '');
  const [avatarColor, setAvatarColor] = useState(currentUser.avatarColor);
  const [customStatus, setCustomStatus] = useState(currentUser.customStatus);
  const [bio, setBio] = useState(currentUser.bio);
  const [uploading, setUploading] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [newAccName, setNewAccName] = useState('');
  const [newAccColor, setNewAccColor] = useState(AVATAR_COLORS[0]);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUsername(currentUser.username);
    setAvatarUrl(currentUser.avatarUrl || '');
    setAvatarColor(currentUser.avatarColor);
    setCustomStatus(currentUser.customStatus);
    setBio(currentUser.bio);
  }, [
    currentUser.id,
    currentUser.username,
    currentUser.avatarUrl,
    currentUser.avatarColor,
    currentUser.customStatus,
    currentUser.bio,
  ]);

  const handleUploadAvatar = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) return;
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: file.name,
          mimeType: file.type || 'image/png',
          dataUrl,
        }),
      });
      if (res.ok) {
        const att = (await res.json()) as { url?: string };
        if (att.url) setAvatarUrl(att.url);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    onUpdateProfile({
      username: username.trim() || currentUser.username,
      avatarUrl: avatarUrl.trim() || undefined,
      avatarColor,
      customStatus: customStatus.trim(),
      bio: bio.trim(),
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1500);
  };

  const switchCandidates = savedAccountIds
    .map((id) => users[id])
    .filter((u): u is UserProfile => !!u);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl h-[560px] max-h-[90vh] rounded-lg bg-[#313338] border border-[#1e1f22] shadow-2xl flex overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left nav */}
        <nav className="w-44 bg-[#2b2d31] p-3 flex flex-col gap-1 border-r border-[#1f2023] shrink-0">
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
            User Settings
          </div>
          <button
            type="button"
            onClick={() => setTab('account')}
            className={`px-2.5 py-1.5 rounded text-sm text-left font-medium transition-colors ${
              tab === 'account'
                ? 'bg-[#404249] text-white'
                : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
            }`}
          >
            My Account
          </button>
          <button
            type="button"
            onClick={() => setTab('switch')}
            className={`px-2.5 py-1.5 rounded text-sm text-left font-medium transition-colors flex items-center gap-2 ${
              tab === 'switch'
                ? 'bg-[#404249] text-white'
                : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Accounts
          </button>

          <div className="mt-auto pt-3 border-t border-[#3f4147]/50">
            <button
              type="button"
              onClick={() => {
                onSignOut();
                onClose();
              }}
              className="w-full px-2.5 py-1.5 rounded text-xs text-left font-medium text-[#f23f43] hover:bg-[#f23f43]/10 flex items-center gap-2 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              Sign Out
            </button>
          </div>
        </nav>

        {/* Right pane */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="px-5 py-3.5 border-b border-[#232428] flex items-center justify-between shrink-0">
            <h2 className="text-base font-semibold text-[#f2f3f5]">
              {tab === 'account' ? 'Account Settings' : 'Switch or Add Account'}
            </h2>
            <button type="button" onClick={onClose} className="p-1 text-[#949ba4] hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 scrollbar-thin">
            {tab === 'account' ? (
              <>
                <div className="flex items-center gap-4 p-3 rounded-lg bg-[#232428]">
                  <Avatar
                    user={{
                      ...currentUser,
                      username: username || currentUser.username,
                      avatarUrl: avatarUrl || undefined,
                      avatarColor,
                    }}
                    size="xl"
                    showStatus
                    isOnline={currentUser.status !== 'invisible'}
                    statusBorderColor="#232428"
                  />
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="text-xs font-mono text-[#949ba4] truncate">
                      Profile ID: {currentUser.id}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadAvatar(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => fileRef.current?.click()}
                        className="px-3 py-1.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {uploading ? 'Uploading...' : 'Upload Avatar'}
                      </button>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          className="px-2.5 py-1.5 rounded bg-[#383a40] hover:bg-[#404249] text-xs text-[#dbdee1]"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                    Status
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    {STATUS_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onUpdateProfile({ status: opt.value })}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded text-xs font-medium transition-colors ${
                          currentUser.status === opt.value
                            ? 'bg-[#404249] text-white ring-1 ring-[#5865f2]'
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                      Display Name / Username
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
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
                      placeholder="What are you up to?"
                      className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                    Bio
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Short bio shown on your profile card"
                    className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2] resize-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                    Avatar Color Accent
                  </label>
                  <div className="flex items-center gap-2">
                    {AVATAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setAvatarColor(c)}
                        className={`w-6 h-6 rounded-full ${
                          avatarColor === c ? 'ring-2 ring-white scale-110' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-4 py-2 rounded bg-[#23a55a] hover:bg-[#1e8f4d] text-white text-sm font-medium flex items-center gap-1.5"
                  >
                    {savedNotice ? (
                      <>
                        <Check className="w-4 h-4" />
                        Saved
                      </>
                    ) : (
                      'Save Changes'
                    )}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-[#949ba4]">
                  Switch between local profile IDs instantly without passwords or tokens.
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
                        className={`w-full flex items-center gap-2.5 p-2.5 rounded transition-colors ${
                          isActive
                            ? 'bg-[#404249] text-white'
                            : 'bg-[#1e1f22] text-[#dbdee1] hover:bg-[#2b2d31]'
                        }`}
                      >
                        <Avatar
                          user={acc}
                          size="sm"
                          showStatus
                          isOnline={acc.status !== 'invisible'}
                          statusBorderColor={isActive ? '#404249' : '#1e1f22'}
                        />
                        <div className="min-w-0 flex-1 text-left">
                          <div className="text-sm font-medium truncate">{acc.username}</div>
                          <div className="text-[11px] text-[#949ba4] font-mono truncate">{acc.id}</div>
                        </div>
                        {isActive && <Check className="w-4 h-4 text-[#23a55a] shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="pt-3 border-t border-[#3f4147]/50 space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                    Create New Local Profile
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newAccName}
                      onChange={(e) => setNewAccName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newAccName.trim()) {
                          onCreateAccount(newAccName.trim(), newAccColor);
                          setNewAccName('');
                          onClose();
                        }
                      }}
                      placeholder="Choose a username"
                      className="flex-1 px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                    />
                    <button
                      type="button"
                      disabled={!newAccName.trim()}
                      onClick={() => {
                        onCreateAccount(newAccName.trim(), newAccColor);
                        setNewAccName('');
                        onClose();
                      }}
                      className="px-3 py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium flex items-center gap-1 disabled:opacity-40"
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
                        className={`w-5 h-5 rounded-full ${
                          newAccColor === c ? 'ring-2 ring-white' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
