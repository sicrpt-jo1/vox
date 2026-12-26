import { memo, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { Role, Server, UserProfile } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

interface MemberListProps {
  server: Server;
  users: Record<string, UserProfile>;
  onlineUserIds: string[];
  onClickMember: (userId: string) => void;
}

const MemberRow = memo(function MemberRow({
  user,
  color,
  isOffline,
  onClick,
}: {
  user: UserProfile;
  color?: string;
  isOffline: boolean;
  onClick: (id: string) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onClick(user.id)}
      className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-[#35373c] transition-colors text-left ${
        isOffline ? 'opacity-50 hover:opacity-80' : ''
      }`}
    >
      <Avatar
        user={user}
        size="sm"
        showStatus
        isOnline={!isOffline}
        statusBorderColor="#2b2d31"
      />
      <div className="min-w-0 flex-1 leading-tight">
        <div
          className="text-sm font-medium truncate"
          style={{ color: isOffline ? '#949ba4' : color || '#dbdee1' }}
        >
          {user.username}
        </div>
        {!isOffline && user.customStatus && (
          <div className="text-[11px] text-[#949ba4] truncate">{user.customStatus}</div>
        )}
      </div>
    </button>
  );
});

const PAGE_SIZE = 40;

export function MemberList({
  server,
  users,
  onlineUserIds,
  onClickMember,
}: MemberListProps) {
  const [query, setQuery] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

  const normalized = query.trim().toLowerCase();

  const { roleGroups, ungroupedOnline, offlineMembers, totalFiltered } = useMemo(() => {
    const sortedRoles = [...server.roles].sort((a, b) => a.position - b.position);
    const matchingMembers = server.members.filter((m) => {
      const u = users[m.userId];
      if (!u) return false;
      if (!normalized) return true;
      if (u.username.toLowerCase().includes(normalized)) return true;
      if (u.id.toLowerCase().includes(normalized)) return true;
      return m.roleIds.some((rid) => {
        const r = server.roles.find((role) => role.id === rid);
        return r?.name.toLowerCase().includes(normalized);
      });
    });

    const online = matchingMembers.filter((m) => {
      const u = users[m.userId];
      return u && onlineUserIds.includes(u.id) && u.status !== 'invisible';
    });

    const offline = matchingMembers.filter((m) => {
      const u = users[m.userId];
      return u && (!onlineUserIds.includes(u.id) || u.status === 'invisible');
    });

    const assigned = new Set<string>();
    const groups: { role: Role; memberIds: string[] }[] = [];

    for (const role of sortedRoles) {
      if (role.hoist === false) continue;
      const memberIds: string[] = [];
      for (const m of online) {
        if (!assigned.has(m.userId) && m.roleIds.includes(role.id)) {
          memberIds.push(m.userId);
          assigned.add(m.userId);
        }
      }
      if (memberIds.length > 0) groups.push({ role, memberIds });
    }

    const ungrouped = online
      .filter((m) => !assigned.has(m.userId))
      .map((m) => {
        const firstRole = sortedRoles.find((r) => m.roleIds.includes(r.id));
        return { userId: m.userId, color: firstRole?.color };
      });

    return {
      roleGroups: groups,
      ungroupedOnline: ungrouped,
      offlineMembers: offline,
      totalFiltered: matchingMembers.length,
    };
  }, [normalized, onlineUserIds, server.members, server.roles, users]);

  let renderedCount = 0;

  return (
    <aside className="hidden lg:flex w-[240px] shrink-0 bg-[#2b2d31] border-l border-[#1f2023] flex-col h-full select-none">
      {/* Member search filter */}
      <div className="p-2.5 border-b border-[#1f2023] shrink-0">
        <div className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#1e1f22]">
          <Search className="w-3.5 h-3.5 text-[#80848e] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleLimit(PAGE_SIZE);
            }}
            placeholder="Filter members or roles"
            className="flex-1 min-w-0 bg-transparent text-xs text-[#f2f3f5] placeholder-[#6d737b] outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-[#80848e] hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin px-2 py-3 space-y-5">
        {totalFiltered === 0 && (
          <div className="px-2 py-6 text-center text-xs text-[#6d737b]">
            No members match "{query}".
          </div>
        )}

        {roleGroups.map(({ role, memberIds }) => {
          const slice = memberIds.slice(0, Math.max(0, visibleLimit - renderedCount));
          if (slice.length === 0) return null;
          renderedCount += slice.length;
          return (
            <div key={role.id} className="space-y-0.5">
              <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] tabular-nums">
                {role.name} — {memberIds.length}
              </div>
              {slice.map((uid) => (
                <MemberRow
                  key={uid}
                  user={users[uid]}
                  color={role.color}
                  isOffline={false}
                  onClick={onClickMember}
                />
              ))}
            </div>
          );
        })}

        {ungroupedOnline.length > 0 && renderedCount < visibleLimit && (
          <div className="space-y-0.5">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] tabular-nums">
              Online — {ungroupedOnline.length}
            </div>
            {ungroupedOnline.slice(0, visibleLimit - renderedCount).map(({ userId, color }) => {
              renderedCount++;
              return (
                <MemberRow
                  key={userId}
                  user={users[userId]}
                  color={color}
                  isOffline={false}
                  onClick={onClickMember}
                />
              );
            })}
          </div>
        )}

        {offlineMembers.length > 0 && renderedCount < visibleLimit && (
          <div className="space-y-0.5">
            <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] tabular-nums">
              Offline — {offlineMembers.length}
            </div>
            {offlineMembers.slice(0, visibleLimit - renderedCount).map((m) => {
              renderedCount++;
              return (
                <MemberRow
                  key={m.userId}
                  user={users[m.userId]}
                  isOffline
                  onClick={onClickMember}
                />
              );
            })}
          </div>
        )}

        {totalFiltered > visibleLimit && (
          <button
            type="button"
            onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
            className="w-full py-1.5 rounded bg-[#232428] hover:bg-[#35373c] text-xs font-medium text-[#dbdee1] transition-colors"
          >
            Show more ({totalFiltered - visibleLimit} remaining)
          </button>
        )}
      </div>
    </aside>
  );
}
