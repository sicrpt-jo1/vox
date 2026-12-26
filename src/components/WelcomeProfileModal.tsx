import { useState } from 'react';
import type { UserProfile } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

const APP_ICON_URL = '/assets/aistudio/Gemini_Generated_Image_03caabb09a644abe_1ea90b0f.jpeg';

interface WelcomeProfileModalProps {
  savedUsers?: UserProfile[];
  onSwitchAccount?: (userId: string) => void;
  onCreateProfile: (username: string, avatarColor: string) => void;
}

const COLORS = ['#5865f2', '#e86a33', '#23a55a', '#4a76a8', '#f0b232', '#9b59b6'];

export function WelcomeProfileModal({
  savedUsers = [],
  onSwitchAccount,
  onCreateProfile,
}: WelcomeProfileModalProps) {
  const [username, setUsername] = useState('');
  const [color, setColor] = useState(COLORS[0]);

  const handleSubmit = () => {
    if (!username.trim()) return;
    onCreateProfile(username.trim(), color);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-lg bg-[#313338] border border-[#1e1f22] shadow-2xl p-6 space-y-5">
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border border-[#1e1f22] bg-[#14171a] shadow-lg">
            <img
              src={APP_ICON_URL}
              alt="Voxcord"
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="text-lg font-semibold text-[#f2f3f5]">
            {savedUsers.length > 0 ? 'Switch or Create Profile' : 'Welcome to Voxcord'}
          </h1>
          <p className="text-xs text-[#949ba4]">
            No password, email, or account setup needed. Start with a clean empty workspace.
          </p>
        </div>

        {savedUsers.length > 0 && onSwitchAccount && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              Saved Local Accounts
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1 scrollbar-thin">
              {savedUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => onSwitchAccount(u.id)}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded bg-[#2b2d31] hover:bg-[#35373c] transition-colors text-left"
                >
                  <Avatar user={u} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#f2f3f5] truncate">{u.username}</div>
                    {u.customStatus && (
                      <div className="text-[11px] text-[#949ba4] truncate">{u.customStatus}</div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              {savedUsers.length > 0 ? 'Or Create New Profile' : 'Username'}
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSubmit()}
              placeholder="Enter a display name"
              className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
              autoFocus={savedUsers.length === 0}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              Avatar Color
            </label>
            <div className="flex items-center gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-7 h-7 rounded-full transition-transform ${
                    color === c ? 'ring-2 ring-white scale-110' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={!username.trim()}
            onClick={handleSubmit}
            className="w-full py-2.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-sm font-medium transition-colors disabled:opacity-40"
          >
            Enter Voxcord
          </button>
        </div>
      </div>
    </div>
  );
}
