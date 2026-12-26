import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { UserProfile } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

interface CreateGroupModalProps {
  users: Record<string, UserProfile>;
  currentUserId: string;
  onClose: () => void;
  onCreateGroup: (name: string, participantIdentifiers: string[]) => void;
}

export function CreateGroupModal({
  users,
  currentUserId,
  onClose,
  onCreateGroup,
}: CreateGroupModalProps) {
  const [groupName, setGroupName] = useState('');
  const [memberInput, setMemberInput] = useState('');
  const [addedIdentifiers, setAddedIdentifiers] = useState<string[]>([]);

  const knownOthers = Object.values(users).filter((u) => u.id !== currentUserId);

  const handleAddIdentifier = () => {
    const clean = memberInput.trim();
    if (!clean) return;
    if (!addedIdentifiers.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setAddedIdentifiers((prev) => [...prev, clean]);
    }
    setMemberInput('');
  };

  const toggleKnown = (userId: string) => {
    setAddedIdentifiers((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleCreate = () => {
    const name = groupName.trim() || 'Group Chat';
    const finalList = [...addedIdentifiers];
    if (memberInput.trim() && !finalList.includes(memberInput.trim())) {
      finalList.push(memberInput.trim());
    }
    onCreateGroup(name, finalList);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-[#313338] border border-[#1e1f22] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#232428] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#f2f3f5]">Create Group Chat</h2>
          <button type="button" onClick={onClose} className="text-[#949ba4] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              Group Name
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
              placeholder="e.g. Weekend Hangout"
              className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              Add Members by Username or ID (Optional)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={memberInput}
                onChange={(e) => setMemberInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddIdentifier();
                  }
                }}
                placeholder="Type username or profile ID"
                className="flex-1 px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
              />
              <button
                type="button"
                onClick={handleAddIdentifier}
                className="px-3 py-2 rounded bg-[#383a40] hover:bg-[#404249] text-white text-xs font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </div>
            {addedIdentifiers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {addedIdentifiers.map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setAddedIdentifiers((prev) => prev.filter((x) => x !== id))}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#2b2d31] text-xs text-[#dbdee1] hover:text-white"
                  >
                    <span>{users[id]?.username || id}</span>
                    <X className="w-3 h-3 text-[#949ba4]" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {knownOthers.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                Available Profiles
              </div>
              <div className="max-h-40 overflow-y-auto scrollbar-thin space-y-1">
                {knownOthers.map((u) => {
                  const selected = addedIdentifiers.includes(u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleKnown(u.id)}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded transition-colors ${
                        selected ? 'bg-[#5865f2]/25 text-white' : 'hover:bg-[#35373c] text-[#dbdee1]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar user={u} size="xs" />
                        <span className="text-sm truncate">{u.username}</span>
                      </div>
                      <span className="text-[11px] font-mono text-[#949ba4]">{u.id}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleCreate}
            className="w-full py-2.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-sm font-medium transition-colors"
          >
            Create Group Chat
          </button>
        </div>
      </div>
    </div>
  );
}
