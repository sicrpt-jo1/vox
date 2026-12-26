import { useState } from 'react';
import { X } from 'lucide-react';

interface CreateJoinServerModalProps {
  onClose: () => void;
  onCreateServer: (name: string, iconColor: string) => void;
  onJoinServer: (serverId: string) => void;
}

const COLORS = ['#5865f2', '#e86a33', '#23a55a', '#4a76a8', '#f0b232', '#9b59b6'];

export function CreateJoinServerModal({
  onClose,
  onCreateServer,
  onJoinServer,
}: CreateJoinServerModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [serverId, setServerId] = useState('');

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
          <h2 className="text-lg font-semibold text-[#f2f3f5]">
            {tab === 'create' ? 'Create a Server' : 'Join a Server'}
          </h2>
          <button type="button" onClick={onClose} className="text-[#949ba4] hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-1 p-2 bg-[#2b2d31] border-b border-[#232428]">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
              tab === 'create' ? 'bg-[#404249] text-white' : 'text-[#949ba4] hover:text-[#dbdee1]'
            }`}
          >
            Create New
          </button>
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`flex-1 py-1.5 rounded text-xs font-medium transition-colors ${
              tab === 'join' ? 'bg-[#404249] text-white' : 'text-[#949ba4] hover:text-[#dbdee1]'
            }`}
          >
            Join via ID / Code
          </button>
        </div>

        <div className="p-5 space-y-4">
          {tab === 'create' ? (
            <>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                  Server Name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && name.trim()) {
                      onCreateServer(name.trim(), color);
                      onClose();
                    }
                  }}
                  placeholder="e.g. Rust Audio Guild"
                  className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                  Icon Accent
                </label>
                <div className="flex items-center gap-2">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-7 h-7 rounded-full ${color === c ? 'ring-2 ring-white' : ''}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={!name.trim()}
                onClick={() => {
                  onCreateServer(name.trim(), color);
                  onClose();
                }}
                className="w-full py-2.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-sm font-medium disabled:opacity-40"
              >
                Create Server
              </button>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                  Server ID, Invite Code, or Link
                </label>
                <input
                  type="text"
                  value={serverId}
                  onChange={(e) => setServerId(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && serverId.trim()) {
                      onJoinServer(serverId.trim());
                      onClose();
                    }
                  }}
                  placeholder="Enter a Server ID or invite code"
                  className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] font-mono outline-none focus:ring-1 focus:ring-[#5865f2]"
                  autoFocus
                />
                <p className="text-[11px] text-[#949ba4]">
                  Paste a Server ID or quick invite code shared by a member.
                </p>
              </div>

              <button
                type="button"
                disabled={!serverId.trim()}
                onClick={() => {
                  onJoinServer(serverId.trim());
                  onClose();
                }}
                className="w-full py-2.5 rounded bg-[#23a55a] hover:bg-[#1e8f4d] text-white text-sm font-medium disabled:opacity-40"
              >
                Join Server
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
