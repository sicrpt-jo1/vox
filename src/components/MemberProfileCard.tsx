import { MessageSquare, X } from 'lucide-react';
import type { Server, UserProfile } from '../shared/types.ts';
import { Avatar, getStatusLabel } from './Avatar.tsx';

interface MemberProfileCardProps {
  user: UserProfile;
  isOnline: boolean;
  isSelf: boolean;
  server?: Server;
  onClose: () => void;
  onStartDm: (userId: string) => void;
  onSetMemberRoles?: (userId: string, roleIds: string[]) => void;
}

export function MemberProfileCard({
  user,
  isOnline,
  isSelf,
  server,
  onClose,
  onStartDm,
  onSetMemberRoles,
}: MemberProfileCardProps) {
  const member = server?.members.find((m) => m.userId === user.id);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-[320px] rounded-lg bg-[#111214] border border-[#2b2d31] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-14 flex items-start justify-end p-2"
          style={{ backgroundColor: user.avatarColor || '#5865f2' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded bg-black/30 hover:bg-black/50 text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 pb-4">
          <div className="-mt-8 flex items-end justify-between mb-3">
            <div className="ring-4 ring-[#111214] rounded-full">
              <Avatar
                user={user}
                size="xl"
                showStatus
                isOnline={isOnline}
                statusBorderColor="#111214"
              />
            </div>
            <span className="text-[11px] font-mono text-[#949ba4]">{user.id}</span>
          </div>

          <div className="bg-[#1e1f22] rounded-lg p-3 space-y-3">
            <div>
              <div className="text-base font-semibold text-[#f2f3f5]">{user.username}</div>
              <div className="text-xs text-[#949ba4]">
                {user.customStatus || getStatusLabel(user.status, isOnline)}
              </div>
            </div>

            {user.bio && (
              <div className="pt-2 border-t border-[#2b2d31]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] mb-1">
                  About
                </div>
                <p className="text-xs text-[#dbdee1] leading-relaxed">{user.bio}</p>
              </div>
            )}

            {server && member && onSetMemberRoles && (
              <div className="pt-2 border-t border-[#2b2d31]">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] mb-1.5">
                  Roles
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {server.roles.map((role) => {
                    const has = member.roleIds.includes(role.id);
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => {
                          const next = has
                            ? member.roleIds.filter((id) => id !== role.id)
                            : [...member.roleIds, role.id];
                          onSetMemberRoles(user.id, next);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                          has
                            ? 'bg-[#2b2d31] border-current'
                            : 'bg-transparent border-[#3f4147] text-[#6d737b] hover:text-[#dbdee1]'
                        }`}
                        style={has ? { color: role.color } : undefined}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: role.color }}
                        />
                        {role.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!isSelf && (
              <button
                type="button"
                onClick={() => {
                  onStartDm(user.id);
                  onClose();
                }}
                className="w-full py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Send Direct Message
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
