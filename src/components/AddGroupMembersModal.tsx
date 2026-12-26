import { useMemo, useState } from 'react';
import { Check, Plus, Search, UserPlus, X } from 'lucide-react';
import type { DirectMessageChannel, UserProfile } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

interface AddGroupMembersModalProps {
  dm: DirectMessageChannel;
  users: Record<string, UserProfile>;
  onlineUserIds: string[];
  onClose: () => void;
  onAddMembers: (targets: string[]) => void;
}

export function AddGroupMembersModal({
  dm,
  users,
  onlineUserIds,
  onClose,
  onAddMembers,
}: AddGroupMembersModalProps) {
  const [query, setQuery] = useState('');
  const [selectedTargets, setSelectedTargets] = useState<string[]>([]);

  const existingSet = useMemo(() => new Set(dm.participantIds), [dm.participantIds]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(users)
      .filter((u) => !existingSet.has(u.id))
      .filter(
        (u) =>
          !q || u.username.toLowerCase().includes(q) || u.id.toLowerCase().includes(q)
      )
      .sort((a, b) => a.username.localeCompare(b.username));
  }, [users, existingSet, query]);

  const toggleTarget = (value: string) => {
    setSelectedTargets((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const addRawInput = () => {
    const parts = query
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setSelectedTargets((prev) => Array.from(new Set([...prev, ...parts])));
    setQuery('');
  };

  const handleSubmit = () => {
    const typed = query
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const allTargets = Array.from(new Set([...selectedTargets, ...typed]));
    if (allTargets.length === 0) return;
    onAddMembers(allTargets);
    onClose();
  };

  const displayChip = (target: string) => users[target]?.username || target;

  const totalToAdd = Array.from(
    new Set([
      ...selectedTargets,
      ...query
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean),
    ])
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg bg-[#313338] border border-[#1e1f22] shadow-2xl overflow-hidden flex flex-col max-h-[82vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-[#232428] flex items-center justify-between shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#f2f3f5] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#5865f2] shrink-0" />
              Add Members
            </h2>
            <p className="text-xs text-[#949ba4] truncate mt-0.5">
              {dm.name || 'Group Chat'} · {dm.participantIds.length} current member
              {dm.participantIds.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#949ba4] hover:text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto scrollbar-thin flex-1">
          {/* Selected chips */}
          {selectedTargets.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedTargets.map((target) => (
                <span
                  key={target}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#5865f2]/20 border border-[#5865f2]/50 text-xs text-[#e0e3ff]"
                >
                  <span className="truncate max-w-[140px]">{displayChip(target)}</span>
                  <button
                    type="button"
                    onClick={() => toggleTarget(target)}
                    className="hover:text-white"
                    aria-label={`Remove ${displayChip(target)}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {/* Search / manual username or ID input */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded bg-[#1e1f22]">
              <Search className="w-4 h-4 text-[#949ba4] shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (query.trim()) addRawInput();
                  }
                }}
                placeholder="Search or enter username / ID (comma-separated)"
                className="flex-1 min-w-0 bg-transparent text-xs text-[#f2f3f5] placeholder-[#6d737b] outline-none"
                autoFocus
              />
            </div>
            <button
              type="button"
              disabled={!query.trim()}
              onClick={addRawInput}
              title="Queue username or ID"
              className="p-2 rounded bg-[#383a40] hover:bg-[#404249] text-[#f2f3f5] disabled:opacity-40 shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Selectable directory of known users */}
          <div className="space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
              Available Users
            </div>
            {candidates.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6d737b]">
                {query.trim()
                  ? 'No matching users found. Press + or Add to invite by exact username/ID.'
                  : 'All known users are already in this group. Enter a username or ID above to invite someone else.'}
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto scrollbar-thin divide-y divide-[#3f4147]/40 border-t border-b border-[#3f4147]/40">
                {candidates.map((u) => {
                  const selected = selectedTargets.includes(u.id);
                  const isOnline =
                    onlineUserIds.includes(u.id) && u.status !== 'invisible';
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => toggleTarget(u.id)}
                      className={`w-full px-2 py-2 flex items-center gap-2.5 text-left transition-colors ${
                        selected ? 'bg-[#5865f2]/15' : 'hover:bg-[#35373c]'
                      }`}
                    >
                      <Avatar user={u} size="sm" showStatus isOnline={isOnline} />
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="text-sm font-medium text-[#f2f3f5] truncate">
                          {u.username}
                        </div>
                        <div className="text-[11px] font-mono text-[#6d737b] truncate">
                          {u.id}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#5865f2] border-[#5865f2] text-white'
                            : 'border-[#4e5058] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#232428] flex items-center justify-end gap-2 shrink-0 bg-[#2b2d31]">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded bg-[#383a40] hover:bg-[#404249] text-xs font-medium text-[#dbdee1]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={totalToAdd === 0}
            onClick={handleSubmit}
            className="px-4 py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add {totalToAdd > 0 ? `${totalToAdd} ` : ''}Member{totalToAdd === 1 ? '' : 's'}
          </button>
        </div>
      </div>
    </div>
  );
}
