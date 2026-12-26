import { useMemo, useRef, useState } from 'react';
import { Trash2, Upload, UserMinus, UserPlus, Users, X } from 'lucide-react';
import type { DirectMessageChannel, UserProfile } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

interface GroupSettingsModalProps {
  dm: DirectMessageChannel;
  users: Record<string, UserProfile>;
  onlineUserIds: string[];
  currentUserId: string;
  onClose: () => void;
  onUpdateGroup: (patch: { name?: string; avatarUrl?: string }) => void;
  onAddMembers: (targets: string[]) => void;
  onRemoveMember: (userId: string) => void;
}

async function uploadGroupAvatar(file: File): Promise<string | null> {
  if (file.size > 5 * 1024 * 1024) return null;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image'));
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
  if (!res.ok) return null;
  const att = (await res.json()) as { url?: string };
  return att.url || null;
}

export function GroupSettingsModal({
  dm,
  users,
  onlineUserIds,
  currentUserId,
  onClose,
  onUpdateGroup,
  onAddMembers,
  onRemoveMember,
}: GroupSettingsModalProps) {
  const [name, setName] = useState(dm.name || 'Group Chat');
  const [avatarUrl, setAvatarUrl] = useState(dm.avatarUrl || '');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [memberInput, setMemberInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const members = useMemo(
    () =>
      dm.participantIds
        .map((id) => users[id])
        .filter((u): u is UserProfile => !!u),
    [dm.participantIds, users]
  );

  const availableUsers = useMemo(
    () =>
      Object.values(users).filter((u) => !dm.participantIds.includes(u.id)),
    [users, dm.participantIds]
  );

  const handleFileChange = async (file: File) => {
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please choose an image file.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Image exceeds 5 MB limit.');
      return;
    }
    setUploading(true);
    try {
      const url = await uploadGroupAvatar(file);
      if (!url) {
        setUploadError('Could not upload image.');
        return;
      }
      setAvatarUrl(url);
      onUpdateGroup({ avatarUrl: url });
    } catch {
      setUploadError('Failed to upload image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveName = () => {
    const clean = name.trim().slice(0, 40);
    if (!clean || clean === dm.name) return;
    onUpdateGroup({ name: clean });
  };

  const handleAddInput = () => {
    const targets = memberInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (targets.length === 0) return;
    onAddMembers(targets);
    setMemberInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-[#313338] border border-[#1e1f22] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#232428] flex items-center justify-between shrink-0">
          <h2 className="text-base font-semibold text-[#f2f3f5]">Group Settings</h2>
          <button type="button" onClick={onClose} className="p-1 text-[#949ba4] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin p-5 space-y-5">
          {/* 1. Group Avatar */}
          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              Group Avatar
            </label>
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-[#5865f2] text-white flex items-center justify-center overflow-hidden shrink-0 border border-[#1e1f22]">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={name || 'Group Avatar'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Users className="w-7 h-7" />
                )}
              </div>
              <div className="space-y-1.5 min-w-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFileChange(f);
                    e.target.value = '';
                  }}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? 'Uploading...' : 'Upload Image'}
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl('');
                        onUpdateGroup({ avatarUrl: '' });
                      }}
                      className="px-2.5 py-1.5 rounded bg-[#383a40] hover:bg-[#404249] text-xs text-[#f23f43] flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
                {uploadError && <p className="text-[11px] text-[#f23f43]">{uploadError}</p>}
              </div>
            </div>
          </div>

          {/* 2. Rename Group */}
          <div className="space-y-2 pt-3 border-t border-[#3f4147]/50">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              Rename Group
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={name}
                maxLength={40}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveName();
                }}
                placeholder="Group name"
                className="flex-1 min-w-0 px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
              />
              <button
                type="button"
                disabled={!name.trim() || name.trim() === dm.name}
                onClick={handleSaveName}
                className="px-3.5 py-2 rounded bg-[#23a55a] hover:bg-[#1e8f4d] disabled:opacity-40 text-white text-xs font-semibold shrink-0"
              >
                Save
              </button>
            </div>
          </div>

          {/* 3. Manage Members */}
          <div className="space-y-3 pt-3 border-t border-[#3f4147]/50">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              Manage Members ({members.length})
            </label>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={memberInput}
                onChange={(e) => setMemberInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddInput();
                }}
                placeholder="Username or ID (comma-separated)"
                className="flex-1 min-w-0 px-3 py-2 rounded bg-[#1e1f22] text-xs text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
              />
              <button
                type="button"
                disabled={!memberInput.trim()}
                onClick={handleAddInput}
                className="px-3 py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] disabled:opacity-40 text-white text-xs font-medium flex items-center gap-1 shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>

            {availableUsers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {availableUsers.slice(0, 8).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => onAddMembers([u.id])}
                    className="px-2 py-1 rounded bg-[#232428] hover:bg-[#383a40] text-[11px] text-[#dbdee1] flex items-center gap-1 transition-colors"
                  >
                    <UserPlus className="w-3 h-3 text-[#5865f2]" />
                    <span className="truncate max-w-[120px]">{u.username}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="space-y-1 max-h-48 overflow-y-auto scrollbar-thin border-t border-[#3f4147]/40 pt-2">
              {members.map((u) => {
                const isOnline = onlineUserIds.includes(u.id) && u.status !== 'invisible';
                const isSelf = u.id === currentUserId;
                return (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded hover:bg-[#2b2d31]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        user={u}
                        size="sm"
                        showStatus
                        isOnline={isOnline}
                        statusBorderColor="#313338"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="text-xs font-medium text-[#f2f3f5] truncate">
                          {u.username}
                          {isSelf && <span className="text-[10px] text-[#949ba4] ml-1">(you)</span>}
                        </div>
                        <div className="text-[10px] font-mono text-[#6d737b] truncate">{u.id}</div>
                      </div>
                    </div>
                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() => onRemoveMember(u.id)}
                        title={`Remove ${u.username}`}
                        className="p-1.5 rounded text-[#949ba4] hover:text-[#f23f43] hover:bg-[#f23f43]/10 shrink-0"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
