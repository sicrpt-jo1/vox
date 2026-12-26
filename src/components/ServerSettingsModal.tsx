import { useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  Hash,
  Lock,
  LogOut,
  MonitorPlay,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Shield,
  Trash2,
  Upload,
  UserMinus,
  Volume2,
  X,
} from 'lucide-react';
import type { Category, Channel, RolePermissions, Server, UserProfile } from '../shared/types.ts';
import {
  DEFAULT_MEMBER_PERMISSIONS,
  PERMISSION_GROUPS,
  PERMISSION_KEYS,
  getMemberPermissions,
  normalizeRolePermissions,
} from '../shared/permissions.ts';

interface ServerSettingsModalProps {
  server: Server;
  users: Record<string, UserProfile>;
  onlineUserIds: string[];
  currentUserId: string;
  onClose: () => void;
  onUpdateServer: (
    patch: Partial<Pick<Server, 'name' | 'description' | 'iconColor' | 'iconUrl' | 'announcement'>>
  ) => void;
  onRegenerateInvite: () => void;
  onLeaveServer: () => void;
  onDeleteServer: () => void;
  onCreateCategory: (name: string, parentId?: string) => void;
  onUpdateCategory: (categoryId: string, patch: Partial<Pick<Category, 'name' | 'parentId'>>) => void;
  onDeleteCategory: (categoryId: string) => void;
  onUpdateChannel: (
    channelId: string,
    patch: Partial<
      Pick<Channel, 'name' | 'topic' | 'categoryId' | 'hidden' | 'allowedRoleIds' | 'allowedMemberIds'>
    >
  ) => void;
  onReorderChannels: (categoryId: string, orderedChannelIds: string[]) => void;
  onDeleteChannel: (channelId: string) => void;
  onCreateRole: (name: string, color: string, hoist: boolean, permissions: RolePermissions) => void;
  onUpdateRole: (
    roleId: string,
    name: string,
    color: string,
    hoist: boolean,
    permissions: RolePermissions
  ) => void;
  onDeleteRole: (roleId: string) => void;
  onSetMemberRoles: (userId: string, roleIds: string[]) => void;
  onKickMember: (userId: string) => void;
}

const COLORS = ['#5865f2', '#e86a33', '#23a55a', '#4a76a8', '#f0b232', '#9b59b6', '#e91e63'];

async function uploadImageFile(file: File): Promise<string | null> {
  if (file.size > 5 * 1024 * 1024) return null;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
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

function formatAuditTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function ServerSettingsModal({
  server,
  users,
  onlineUserIds,
  currentUserId,
  onClose,
  onUpdateServer,
  onRegenerateInvite,
  onLeaveServer,
  onDeleteServer,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onUpdateChannel,
  onReorderChannels,
  onDeleteChannel,
  onCreateRole,
  onUpdateRole,
  onDeleteRole,
  onSetMemberRoles,
  onKickMember,
}: ServerSettingsModalProps) {
  const perms = useMemo(
    () => getMemberPermissions(server, currentUserId),
    [server, currentUserId]
  );

  const [tab, setTab] = useState<'overview' | 'channels' | 'roles' | 'members' | 'stats' | 'audit'>(
    'overview'
  );

  // Overview
  const [name, setName] = useState(server.name);
  const [description, setDescription] = useState(server.description || '');
  const [iconColor, setIconColor] = useState(server.iconColor);
  const [iconUrl, setIconUrl] = useState(server.iconUrl || '');
  const [announcement, setAnnouncement] = useState(server.announcement || '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteServer, setConfirmDeleteServer] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const iconInputRef = useRef<HTMLInputElement>(null);

  // Categories & Channels
  const [newCatName, setNewCatName] = useState('');
  const [parentCatId, setParentCatId] = useState('');
  const [renamingCatId, setRenamingCatId] = useState<string | null>(null);
  const [catRenameDraft, setCatRenameDraft] = useState('');
  const [editingChId, setEditingChId] = useState<string | null>(null);
  const [chNameDraft, setChNameDraft] = useState('');
  const [chTopicDraft, setChTopicDraft] = useState('');
  const [chCatDraft, setChCatDraft] = useState('');
  const [chHiddenDraft, setChHiddenDraft] = useState(false);
  const [chAllowedRolesDraft, setChAllowedRolesDraft] = useState<string[]>([]);
  const [chAllowedMembersDraft, setChAllowedMembersDraft] = useState<string[]>([]);

  // Roles
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleColor, setNewRoleColor] = useState('#58b9ff');
  const [newRoleHoist, setNewRoleHoist] = useState(true);
  const [editingRoleId, setEditingRoleId] = useState<string | null>(null);
  const [editRoleName, setEditRoleName] = useState('');
  const [editRoleColor, setEditRoleColor] = useState('#58b9ff');
  const [editRoleHoist, setEditRoleHoist] = useState(true);
  const [editRolePerms, setEditRolePerms] = useState<RolePermissions>({
    ...DEFAULT_MEMBER_PERMISSIONS,
  });

  // Members & Audit
  const [memberSearch, setMemberSearch] = useState('');
  const [auditFilter, setAuditFilter] = useState('');

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleIconUpload = async (file: File) => {
    setUploadingIcon(true);
    try {
      const url = await uploadImageFile(file);
      if (url) setIconUrl(url);
    } finally {
      setUploadingIcon(false);
    }
  };

  const moveChannel = (categoryId: string, channelId: string, direction: -1 | 1) => {
    const ordered = server.channels
      .filter((c) => c.categoryId === categoryId)
      .sort((a, b) => a.position - b.position)
      .map((c) => c.id);
    const idx = ordered.indexOf(channelId);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= ordered.length) return;
    [ordered[idx], ordered[target]] = [ordered[target], ordered[idx]];
    onReorderChannels(categoryId, ordered);
  };

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return server.members.filter((m) => {
      const u = users[m.userId];
      if (!u) return false;
      if (!q) return true;
      if (u.username.toLowerCase().includes(q) || u.id.toLowerCase().includes(q)) return true;
      return m.roleIds.some((rid) =>
        server.roles.find((r) => r.id === rid)?.name.toLowerCase().includes(q)
      );
    });
  }, [memberSearch, server.members, server.roles, users]);

  const memberStats = useMemo(() => {
    const total = server.members.length;
    const online = server.members.filter((m) => {
      const u = users[m.userId];
      return u && onlineUserIds.includes(u.id) && u.status !== 'invisible';
    }).length;
    const byRole = server.roles.map((r) => ({
      role: r,
      count: server.members.filter((m) => m.roleIds.includes(r.id)).length,
    }));
    const noRoleCount = server.members.filter((m) => m.roleIds.length === 0).length;
    return { total, online, offline: Math.max(0, total - online), byRole, noRoleCount };
  }, [onlineUserIds, server.members, server.roles, users]);

  const filteredLogs = useMemo(() => {
    const logs = server.auditLogs || [];
    const q = auditFilter.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter((entry) => {
      const actorName = users[entry.actorId]?.username || entry.actorId;
      return (
        entry.action.toLowerCase().includes(q) ||
        entry.target.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        actorName.toLowerCase().includes(q)
      );
    });
  }, [auditFilter, server.auditLogs, users]);

  const startEditChannel = (ch: Channel) => {
    setEditingChId(ch.id);
    setChNameDraft(ch.name);
    setChTopicDraft(ch.topic || '');
    setChCatDraft(ch.categoryId);
    setChHiddenDraft(Boolean(ch.hidden));
    setChAllowedRolesDraft(ch.allowedRoleIds ? [...ch.allowedRoleIds] : []);
    setChAllowedMembersDraft(ch.allowedMemberIds ? [...ch.allowedMemberIds] : []);
  };

  const saveEditChannel = (ch: Channel) => {
    onUpdateChannel(ch.id, {
      name: chNameDraft.trim() || ch.name,
      topic: chTopicDraft.trim(),
      categoryId: chCatDraft || ch.categoryId,
      hidden: chHiddenDraft,
      allowedRoleIds: chAllowedRolesDraft,
      allowedMemberIds: chAllowedMembersDraft,
    });
    setEditingChId(null);
  };

  const navItems: { key: typeof tab; label: string; count?: number; visible?: boolean }[] = [
    { key: 'overview', label: 'Overview', visible: true },
    { key: 'channels', label: 'Channels', visible: true },
    { key: 'roles', label: 'Roles & Perms', visible: true },
    { key: 'members', label: 'Members', count: server.members.length, visible: true },
    { key: 'stats', label: 'Stats', visible: perms.view_member_stats },
    { key: 'audit', label: 'Audit Log', count: server.auditLogs?.length || 0, visible: perms.view_audit_log },
  ];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[640px] max-h-[92vh] rounded-lg bg-[#313338] border border-[#1e1f22] shadow-2xl flex overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Nav */}
        <nav className="w-48 bg-[#2b2d31] p-3 flex flex-col gap-1 border-r border-[#1f2023] shrink-0">
          <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#949ba4] truncate">
            {server.name}
          </div>
          {navItems
            .filter((item) => item.visible !== false)
            .map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`px-2.5 py-1.5 rounded text-sm text-left font-medium transition-colors flex items-center justify-between ${
                  tab === item.key
                    ? 'bg-[#404249] text-white'
                    : 'text-[#949ba4] hover:bg-[#35373c] hover:text-[#dbdee1]'
                }`}
              >
                <span className="truncate">{item.label}</span>
                {item.count !== undefined && (
                  <span className="text-[11px] font-mono text-[#949ba4] tabular-nums ml-1">
                    {item.count}
                  </span>
                )}
              </button>
            ))}

          <div className="mt-auto pt-3 border-t border-[#3f4147]/50 space-y-1">
            <button
              type="button"
              onClick={() => {
                onLeaveServer();
                onClose();
              }}
              className="w-full px-2.5 py-1.5 rounded text-xs text-left font-medium text-[#f0b232] hover:bg-[#f0b232]/10 flex items-center gap-2 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              Leave Server
            </button>
          </div>
        </nav>

        {/* Right Pane */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="px-5 py-3.5 border-b border-[#232428] flex items-center justify-between shrink-0">
            <h2 className="text-base font-semibold text-[#f2f3f5] flex items-center gap-2">
              {tab === 'overview' && 'Server Overview'}
              {tab === 'channels' && 'Categories & Channels'}
              {tab === 'roles' && (
                <>
                  <Shield className="w-4 h-4 text-[#5865f2]" />
                  Roles & Permissions
                </>
              )}
              {tab === 'members' && `Members (${server.members.length})`}
              {tab === 'stats' && (
                <>
                  <BarChart3 className="w-4 h-4 text-[#23a55a]" />
                  Member Stats
                </>
              )}
              {tab === 'audit' && (
                <>
                  <ScrollText className="w-4 h-4 text-[#f0b232]" />
                  Server Audit Log
                </>
              )}
            </h2>
            <button type="button" onClick={onClose} className="p-1 text-[#949ba4] hover:text-white">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-5 scrollbar-thin">
            {tab === 'overview' && (
              <>
                <div className="flex items-start gap-4">
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <div
                      className="w-16 h-16 rounded-2xl overflow-hidden flex items-center justify-center font-bold text-lg text-white border border-[#1e1f22]"
                      style={{ backgroundColor: iconUrl.trim() ? '#2b2d31' : iconColor }}
                    >
                      {iconUrl.trim() ? (
                        <img
                          src={iconUrl.trim()}
                          alt={name || server.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{server.initials}</span>
                      )}
                    </div>
                    {perms.manage_server && (
                      <>
                        <input
                          ref={iconInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleIconUpload(f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          disabled={uploadingIcon}
                          onClick={() => iconInputRef.current?.click()}
                          className="px-2 py-1 rounded bg-[#383a40] hover:bg-[#404249] text-[11px] font-medium text-[#dbdee1] flex items-center gap-1 disabled:opacity-50"
                        >
                          <Upload className="w-3 h-3" />
                          {uploadingIcon ? 'Uploading...' : 'Upload'}
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex-1 space-y-3 min-w-0">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                        Server Name
                      </label>
                      <input
                        type="text"
                        disabled={!perms.manage_server}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2] disabled:opacity-60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                        Custom Icon URL (or upload left)
                      </label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          disabled={!perms.manage_server}
                          value={iconUrl}
                          onChange={(e) => setIconUrl(e.target.value)}
                          placeholder="https://example.com/icon.png"
                          className="flex-1 min-w-0 px-3 py-2 rounded bg-[#1e1f22] text-xs text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2] disabled:opacity-60"
                        />
                        {iconUrl && perms.manage_server && (
                          <button
                            type="button"
                            onClick={() => setIconUrl('')}
                            className="px-2 py-2 rounded bg-[#383a40] hover:bg-[#404249] text-xs text-[#dbdee1]"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                    Server Description
                  </label>
                  <input
                    type="text"
                    disabled={!perms.manage_server}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short summary of what this server is for"
                    className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2] disabled:opacity-60"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                    Server Announcement Banner
                  </label>
                  <textarea
                    rows={2}
                    disabled={!perms.manage_server}
                    value={announcement}
                    onChange={(e) => setAnnouncement(e.target.value)}
                    placeholder="Pinned notice shown across server text channels"
                    className="w-full px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2] resize-none disabled:opacity-60"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                    Fallback Icon Color
                  </label>
                  <div className="flex items-center gap-2">
                    {COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        disabled={!perms.manage_server}
                        onClick={() => setIconColor(c)}
                        className={`w-7 h-7 rounded-full ${iconColor === c ? 'ring-2 ring-white' : ''} disabled:opacity-50`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                      Server ID
                    </label>
                    <div className="flex items-center gap-1.5">
                      <code className="flex-1 min-w-0 truncate px-2.5 py-2 rounded bg-[#1e1f22] font-mono text-xs text-[#dbdee1]">
                        {server.id}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText('id', server.id)}
                        className="p-2 rounded bg-[#383a40] hover:bg-[#404249] text-white shrink-0"
                        title="Copy Server ID"
                      >
                        {copiedKey === 'id' ? (
                          <Check className="w-3.5 h-3.5 text-[#23a55a]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {server.inviteCode && (
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                        Quick Invite Code
                      </label>
                      <div className="flex items-center gap-1.5">
                        <code className="flex-1 min-w-0 truncate px-2.5 py-2 rounded bg-[#1e1f22] font-mono text-xs text-[#f0b232]">
                          {server.inviteCode}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyText('invite', server.inviteCode!)}
                          className="p-2 rounded bg-[#383a40] hover:bg-[#404249] text-white shrink-0"
                          title="Copy Invite Code"
                        >
                          {copiedKey === 'invite' ? (
                            <Check className="w-3.5 h-3.5 text-[#23a55a]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {perms.manage_invites && (
                          <button
                            type="button"
                            onClick={onRegenerateInvite}
                            className="p-2 rounded bg-[#383a40] hover:bg-[#404249] text-[#dbdee1] shrink-0"
                            title="Regenerate Invite Code"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {server.inviteCode && (
                  <button
                    type="button"
                    onClick={() => copyText('link', `voxcord://join/${server.inviteCode}`)}
                    className="text-xs text-[#5865f2] hover:underline flex items-center gap-1.5"
                  >
                    {copiedKey === 'link' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#23a55a]" />
                        <span className="text-[#23a55a]">Invite link copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy invite link (voxcord://join/{server.inviteCode})
                      </>
                    )}
                  </button>
                )}

                {perms.manage_server && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#3f4147]/50">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateServer({
                          name: name.trim() || server.name,
                          description: description.trim(),
                          iconColor,
                          iconUrl: iconUrl.trim(),
                          announcement: announcement.trim(),
                        });
                        onClose();
                      }}
                      className="px-4 py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-sm font-medium"
                    >
                      Save Changes
                    </button>

                    {confirmDeleteServer ? (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#f23f43]">Delete permanently?</span>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteServer();
                            onClose();
                          }}
                          className="px-3 py-1.5 rounded bg-[#f23f43] hover:bg-[#da373c] text-white text-xs font-medium"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteServer(false)}
                          className="px-2.5 py-1.5 rounded bg-[#383a40] text-xs text-[#dbdee1]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteServer(true)}
                        className="px-3 py-2 rounded bg-[#f23f43]/15 hover:bg-[#f23f43] text-[#f23f43] hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Server
                      </button>
                    )}
                  </div>
                )}
              </>
            )}

            {tab === 'channels' && (
              <>
                {!perms.manage_channels && !perms.manage_categories && !perms.reorder_channels && (
                  <p className="text-xs text-[#f0b232]">
                    Read-only view — your role does not have channel or category management permissions.
                  </p>
                )}

                {perms.manage_categories && (
                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                      Create Category (Optional Nested Parent)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="e.g. Streams"
                        className="flex-1 min-w-[140px] px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                      />
                      <select
                        value={parentCatId}
                        onChange={(e) => setParentCatId(e.target.value)}
                        className="px-2.5 py-2 rounded bg-[#1e1f22] text-xs text-[#dbdee1] outline-none"
                      >
                        <option value="">Top-level</option>
                        {server.categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            Inside: {c.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!newCatName.trim()}
                        onClick={() => {
                          onCreateCategory(newCatName.trim(), parentCatId || undefined);
                          setNewCatName('');
                          setParentCatId('');
                        }}
                        className="px-3 py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium flex items-center gap-1 disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  {server.categories.map((cat) => {
                    const catChannels = server.channels
                      .filter((c) => c.categoryId === cat.id)
                      .sort((a, b) => a.position - b.position);
                    const parentName = cat.parentId
                      ? server.categories.find((p) => p.id === cat.parentId)?.name
                      : undefined;

                    return (
                      <div key={cat.id} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          {renamingCatId === cat.id ? (
                            <input
                              type="text"
                              value={catRenameDraft}
                              onChange={(e) => setCatRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && catRenameDraft.trim()) {
                                  onUpdateCategory(cat.id, { name: catRenameDraft.trim() });
                                  setRenamingCatId(null);
                                }
                                if (e.key === 'Escape') setRenamingCatId(null);
                              }}
                              onBlur={() => {
                                if (catRenameDraft.trim() && catRenameDraft.trim() !== cat.name) {
                                  onUpdateCategory(cat.id, { name: catRenameDraft.trim() });
                                }
                                setRenamingCatId(null);
                              }}
                              className="px-2 py-0.5 rounded bg-[#1e1f22] text-xs font-semibold text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                              autoFocus
                            />
                          ) : (
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                              {parentName ? `${parentName} / ` : ''}
                              {cat.name}
                            </div>
                          )}

                          {perms.manage_categories && (
                            <div className="flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingCatId(cat.id);
                                  setCatRenameDraft(cat.name);
                                }}
                                title="Rename category"
                                className="p-1 text-[#949ba4] hover:text-white"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteCategory(cat.id)}
                                title="Delete category"
                                className="p-1 text-[#949ba4] hover:text-[#f23f43]"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="divide-y divide-[#3f4147]/50 border-t border-b border-[#3f4147]/50">
                          {catChannels.length === 0 ? (
                            <div className="py-2 text-xs text-[#6d737b]">No channels yet.</div>
                          ) : (
                            catChannels.map((ch, idx) => (
                              <div key={ch.id} className="py-2 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0 flex-1">
                                    {ch.type === 'text' ? (
                                      <Hash className="w-4 h-4 text-[#80848e] shrink-0" />
                                    ) : ch.type === 'stage' ? (
                                      <MonitorPlay className="w-4 h-4 text-[#23a55a] shrink-0" />
                                    ) : (
                                      <Volume2 className="w-4 h-4 text-[#80848e] shrink-0" />
                                    )}
                                    <span className="text-sm text-[#dbdee1] truncate">{ch.name}</span>
                                    {ch.hidden && (
                                      <span
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#f0b232]/15 text-[#f0b232] text-[10px] font-medium shrink-0"
                                        title="Hidden channel"
                                      >
                                        <Lock className="w-2.5 h-2.5" />
                                        Hidden
                                      </span>
                                    )}
                                    {ch.topic && (
                                      <span className="text-[11px] text-[#6d737b] truncate hidden sm:inline">
                                        {ch.topic}
                                      </span>
                                    )}
                                  </div>

                                  {(perms.reorder_channels || perms.manage_channels) && (
                                    <div className="flex items-center gap-0.5 shrink-0">
                                      {perms.reorder_channels && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() => moveChannel(cat.id, ch.id, -1)}
                                            title="Move up"
                                            className="p-1 text-[#949ba4] hover:text-white disabled:opacity-25"
                                          >
                                            <ArrowUp className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            disabled={idx === catChannels.length - 1}
                                            onClick={() => moveChannel(cat.id, ch.id, 1)}
                                            title="Move down"
                                            className="p-1 text-[#949ba4] hover:text-white disabled:opacity-25"
                                          >
                                            <ArrowDown className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      )}
                                      {perms.manage_channels && (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              editingChId === ch.id
                                                ? setEditingChId(null)
                                                : startEditChannel(ch)
                                            }
                                            title="Edit channel"
                                            className="p-1 text-[#949ba4] hover:text-white"
                                          >
                                            <Pencil className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => onDeleteChannel(ch.id)}
                                            title="Delete channel"
                                            className="p-1 text-[#949ba4] hover:text-[#f23f43]"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {editingChId === ch.id && (
                                  <div className="p-2.5 rounded bg-[#232428] border border-[#3f4147] space-y-2">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <input
                                        type="text"
                                        value={chNameDraft}
                                        onChange={(e) => setChNameDraft(e.target.value)}
                                        placeholder="Channel name"
                                        className="px-2.5 py-1.5 rounded bg-[#1e1f22] text-xs text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                                      />
                                      <select
                                        value={chCatDraft}
                                        onChange={(e) => setChCatDraft(e.target.value)}
                                        className="px-2 py-1.5 rounded bg-[#1e1f22] text-xs text-[#dbdee1] outline-none"
                                      >
                                        {server.categories.map((optionCat) => (
                                          <option key={optionCat.id} value={optionCat.id}>
                                            Category: {optionCat.name}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    <input
                                      type="text"
                                      value={chTopicDraft}
                                      onChange={(e) => setChTopicDraft(e.target.value)}
                                      placeholder="Channel topic (optional)"
                                      className="w-full px-2.5 py-1.5 rounded bg-[#1e1f22] text-xs text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                                    />
                                    <div className="pt-2 border-t border-[#3f4147]/50 space-y-2.5">
                                      <label className="flex items-center gap-2 text-xs text-[#f2f3f5] cursor-pointer select-none">
                                        <input
                                          type="checkbox"
                                          checked={chHiddenDraft}
                                          onChange={(e) => setChHiddenDraft(e.target.checked)}
                                          className="accent-[#5865f2]"
                                        />
                                        <Lock className="w-3.5 h-3.5 text-[#f0b232]" />
                                        <span className="font-medium">Hidden Channel</span>
                                        <span className="text-[11px] text-[#949ba4]">
                                          Hide from sidebar unless allowed below (owner &amp; managers always see it)
                                        </span>
                                      </label>

                                      {chHiddenDraft && (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-2.5 rounded bg-[#1e1f22] border border-[#3f4147]/60">
                                          <div className="space-y-1.5">
                                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#949ba4]">
                                              Allowed Roles
                                            </div>
                                            {server.roles.length === 0 ? (
                                              <p className="text-[11px] text-[#6d737b]">No roles created yet.</p>
                                            ) : (
                                              <div className="space-y-1 max-h-32 overflow-y-auto scrollbar-thin">
                                                {server.roles.map((r) => {
                                                  const checked = chAllowedRolesDraft.includes(r.id);
                                                  return (
                                                    <label
                                                      key={r.id}
                                                      className="flex items-center gap-2 text-xs cursor-pointer select-none px-1 py-0.5 rounded hover:bg-[#2b2d31]"
                                                    >
                                                      <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={(e) =>
                                                          setChAllowedRolesDraft((prev) =>
                                                            e.target.checked
                                                              ? [...prev, r.id]
                                                              : prev.filter((id) => id !== r.id)
                                                          )
                                                        }
                                                        className="accent-[#5865f2]"
                                                      />
                                                      <span
                                                        className="w-2 h-2 rounded-full shrink-0"
                                                        style={{ backgroundColor: r.color }}
                                                      />
                                                      <span className="truncate" style={{ color: r.color }}>
                                                        {r.name}
                                                      </span>
                                                    </label>
                                                  );
                                                })}
                                              </div>
                                            )}
                                          </div>

                                          <div className="space-y-1.5">
                                            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#949ba4]">
                                              Allowed Members
                                            </div>
                                            <div className="space-y-1 max-h-32 overflow-y-auto scrollbar-thin">
                                              {server.members.filter((m) => m.userId !== server.ownerId).length === 0 ? (
                                                <p className="text-[11px] text-[#6d737b]">
                                                  Only the server owner is in this server.
                                                </p>
                                              ) : (
                                                server.members.map((m) => {
                                                  const u = users[m.userId];
                                                  if (!u || m.userId === server.ownerId) return null;
                                                  const checked = chAllowedMembersDraft.includes(m.userId);
                                                  return (
                                                    <label
                                                      key={m.userId}
                                                      className="flex items-center gap-2 text-xs text-[#dbdee1] cursor-pointer select-none px-1 py-0.5 rounded hover:bg-[#2b2d31]"
                                                    >
                                                      <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={(e) =>
                                                          setChAllowedMembersDraft((prev) =>
                                                            e.target.checked
                                                              ? [...prev, m.userId]
                                                              : prev.filter((id) => id !== m.userId)
                                                          )
                                                        }
                                                        className="accent-[#5865f2]"
                                                      />
                                                      <span className="truncate">{u.username}</span>
                                                    </label>
                                                  );
                                                })
                                              )}
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setEditingChId(null)}
                                        className="px-2.5 py-1 rounded bg-[#383a40] text-xs text-[#dbdee1]"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => saveEditChannel(ch)}
                                        className="px-2.5 py-1 rounded bg-[#5865f2] hover:bg-[#4752c4] text-xs font-medium text-white"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {tab === 'roles' && (
              <>
                <p className="text-xs text-[#949ba4]">
                  Configure role colors, sidebar display grouping, and lightweight capability flags. Server owners always retain full control.
                </p>

                {perms.manage_roles && (
                  <div className="p-3 rounded-lg bg-[#2b2d31] space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={newRoleName}
                        onChange={(e) => setNewRoleName(e.target.value)}
                        placeholder="New role name (e.g. Moderator)"
                        className="flex-1 min-w-[160px] px-3 py-2 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                      />
                      <input
                        type="color"
                        value={newRoleColor}
                        onChange={(e) => setNewRoleColor(e.target.value)}
                        className="w-9 h-9 rounded bg-transparent cursor-pointer border-0"
                        title="Pick role color"
                      />
                      <label className="flex items-center gap-1.5 text-xs text-[#dbdee1] cursor-pointer select-none px-1">
                        <input
                          type="checkbox"
                          checked={newRoleHoist}
                          onChange={(e) => setNewRoleHoist(e.target.checked)}
                          className="accent-[#5865f2]"
                        />
                        Group separately
                      </label>
                      <button
                        type="button"
                        disabled={!newRoleName.trim()}
                        onClick={() => {
                          onCreateRole(newRoleName.trim(), newRoleColor, newRoleHoist, {
                            ...DEFAULT_MEMBER_PERMISSIONS,
                          });
                          setNewRoleName('');
                        }}
                        className="px-3 py-2 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium disabled:opacity-40"
                      >
                        Create Role
                      </button>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {server.roles.map((r) => {
                    const isEditing = editingRoleId === r.id;
                    const normalizedPerms = normalizeRolePermissions(r);
                    const enabledCount = PERMISSION_KEYS.filter((p) => normalizedPerms[p.key]).length;

                    return (
                      <div key={r.id} className="rounded-lg bg-[#2b2d31] border border-[#1e1f22] overflow-hidden">
                        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: r.color }}
                            />
                            <span className="text-sm font-semibold truncate" style={{ color: r.color }}>
                              {r.name}
                            </span>
                            <span className="text-[11px] text-[#949ba4] font-mono tabular-nums">
                              {enabledCount}/{PERMISSION_KEYS.length} perms
                            </span>
                            {r.hoist === false && (
                              <span className="text-[10px] text-[#6d737b]">(not grouped)</span>
                            )}
                          </div>

                          {perms.manage_roles && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (isEditing) {
                                    setEditingRoleId(null);
                                  } else {
                                    setEditingRoleId(r.id);
                                    setEditRoleName(r.name);
                                    setEditRoleColor(r.color);
                                    setEditRoleHoist(r.hoist !== false);
                                    setEditRolePerms(normalizeRolePermissions(r));
                                  }
                                }}
                                className="px-2 py-1 rounded bg-[#383a40] hover:bg-[#404249] text-xs text-[#dbdee1] flex items-center gap-1"
                              >
                                <Pencil className="w-3 h-3" />
                                {isEditing ? 'Close' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteRole(r.id)}
                                title="Delete role"
                                className="p-1.5 text-[#949ba4] hover:text-[#f23f43]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        {isEditing && (
                          <div className="px-3.5 pb-3.5 pt-2 border-t border-[#3f4147]/50 space-y-3 bg-[#232428]">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <input
                                type="color"
                                value={editRoleColor}
                                onChange={(e) => setEditRoleColor(e.target.value)}
                                className="w-8 h-8 rounded bg-transparent cursor-pointer border-0"
                              />
                              <input
                                type="text"
                                value={editRoleName}
                                onChange={(e) => setEditRoleName(e.target.value)}
                                className="flex-1 min-w-[140px] px-2.5 py-1.5 rounded bg-[#1e1f22] text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2]"
                              />
                              <label className="flex items-center gap-1.5 text-xs text-[#dbdee1] cursor-pointer select-none">
                                <input
                                  type="checkbox"
                                  checked={editRoleHoist}
                                  onChange={(e) => setEditRoleHoist(e.target.checked)}
                                  className="accent-[#5865f2]"
                                />
                                Display separately in Member List
                              </label>
                            </div>

                            <div className="space-y-4">
                              {PERMISSION_GROUPS.map((group) => {
                                const groupPerms = PERMISSION_KEYS.filter((p) => p.group === group);
                                return (
                                  <div key={group} className="space-y-2">
                                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[#949ba4] border-b border-[#3f4147]/50 pb-1">
                                      {group}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {groupPerms.map((perm) => (
                                        <label
                                          key={perm.key}
                                          className="flex items-start gap-2.5 p-2 rounded bg-[#1e1f22] hover:bg-[#1a1b1e] cursor-pointer select-none"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={editRolePerms[perm.key]}
                                            onChange={(e) =>
                                              setEditRolePerms((prev) => ({
                                                ...prev,
                                                [perm.key]: e.target.checked,
                                              }))
                                            }
                                            className="mt-0.5 accent-[#5865f2]"
                                          />
                                          <div className="min-w-0 leading-tight">
                                            <div className="text-xs font-medium text-[#f2f3f5]">
                                              {perm.label}
                                            </div>
                                            <div className="text-[11px] text-[#949ba4] mt-0.5">
                                              {perm.description}
                                            </div>
                                          </div>
                                        </label>
                                      ))}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingRoleId(null)}
                                className="px-3 py-1.5 rounded bg-[#383a40] text-xs text-[#dbdee1]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (editRoleName.trim()) {
                                    onUpdateRole(
                                      r.id,
                                      editRoleName.trim(),
                                      editRoleColor,
                                      editRoleHoist,
                                      editRolePerms
                                    );
                                  }
                                  setEditingRoleId(null);
                                }}
                                className="px-3.5 py-1.5 rounded bg-[#23a55a] hover:bg-[#1e8f4d] text-white text-xs font-semibold"
                              >
                                Save Role
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {tab === 'members' && (
              <>
                <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#1e1f22]">
                  <Search className="w-4 h-4 text-[#949ba4] shrink-0" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Filter members by name, ID, or role..."
                    className="flex-1 bg-transparent text-xs text-[#f2f3f5] outline-none placeholder-[#6d737b]"
                  />
                </div>

                <div className="divide-y divide-[#3f4147]/50 border-t border-b border-[#3f4147]/50">
                  {filteredMembers.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#949ba4]">
                      No members match your filter.
                    </div>
                  ) : (
                    filteredMembers.map((m) => {
                      const u = users[m.userId];
                      if (!u) return null;
                      const isSelf = m.userId === currentUserId;
                      return (
                        <div key={m.userId} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-[#f2f3f5] truncate">
                                {u.username}
                              </span>
                              {m.userId === server.ownerId && (
                                <span className="text-[10px] uppercase tracking-wider font-semibold text-[#f0b232]">
                                  Owner
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {server.roles.map((r) => {
                                const has = m.roleIds.includes(r.id);
                                return (
                                  <button
                                    key={r.id}
                                    type="button"
                                    disabled={!perms.assign_roles}
                                    onClick={() => {
                                      const next = has
                                        ? m.roleIds.filter((id) => id !== r.id)
                                        : [...m.roleIds, r.id];
                                      onSetMemberRoles(m.userId, next);
                                    }}
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium border transition-colors ${
                                      has
                                        ? 'border-current bg-[#1e1f22]'
                                        : 'border-[#3f4147] text-[#6d737b] hover:text-[#dbdee1]'
                                    } disabled:cursor-default`}
                                    style={has ? { color: r.color } : undefined}
                                  >
                                    {r.name}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {!isSelf && perms.kick_members && m.userId !== server.ownerId && (
                            <button
                              type="button"
                              onClick={() => onKickMember(m.userId)}
                              title={`Remove ${u.username}`}
                              className="p-1.5 rounded text-[#949ba4] hover:text-[#f23f43] hover:bg-[#f23f43]/10 shrink-0"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}

            {tab === 'stats' && perms.view_member_stats && (
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-4 rounded-lg bg-[#2b2d31] border border-[#1e1f22]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                      Total Members
                    </div>
                    <div className="text-2xl font-bold text-[#f2f3f5] font-mono tabular-nums mt-1">
                      {memberStats.total}
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-[#2b2d31] border border-[#1e1f22]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                      Online Now
                    </div>
                    <div className="text-2xl font-bold text-[#23a55a] font-mono tabular-nums mt-1">
                      {memberStats.online}
                    </div>
                  </div>
                  <div className="p-4 rounded-lg bg-[#2b2d31] border border-[#1e1f22]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                      Offline
                    </div>
                    <div className="text-2xl font-bold text-[#949ba4] font-mono tabular-nums mt-1">
                      {memberStats.offline}
                    </div>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#949ba4]">
                    Role Breakdown
                  </div>
                  <div className="space-y-2">
                    {memberStats.byRole.map(({ role, count }) => {
                      const pct =
                        memberStats.total > 0 ? Math.round((count / memberStats.total) * 100) : 0;
                      return (
                        <div key={role.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium flex items-center gap-2" style={{ color: role.color }}>
                              <span
                                className="w-2.5 h-2.5 rounded-full"
                                style={{ backgroundColor: role.color }}
                              />
                              {role.name}
                            </span>
                            <span className="text-[#949ba4] font-mono tabular-nums">
                              {count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#1e1f22] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: role.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-[#3f4147]/50 text-[#949ba4]">
                      <span>Members with no role</span>
                      <span className="font-mono tabular-nums">{memberStats.noRoleCount}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#3f4147]/50 text-xs">
                  <div className="p-3 rounded bg-[#2b2d31]">
                    <div className="text-[#949ba4]">Categories</div>
                    <div className="text-lg font-semibold text-[#f2f3f5] font-mono tabular-nums">
                      {server.categories.length}
                    </div>
                  </div>
                  <div className="p-3 rounded bg-[#2b2d31]">
                    <div className="text-[#949ba4]">Channels</div>
                    <div className="text-lg font-semibold text-[#f2f3f5] font-mono tabular-nums">
                      {server.channels.length}
                    </div>
                  </div>
                  <div className="p-3 rounded bg-[#2b2d31]">
                    <div className="text-[#949ba4]">Audit Entries</div>
                    <div className="text-lg font-semibold text-[#f2f3f5] font-mono tabular-nums">
                      {server.auditLogs?.length || 0}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {tab === 'audit' && perms.view_audit_log && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 px-3 py-2 rounded bg-[#1e1f22]">
                  <Search className="w-4 h-4 text-[#949ba4] shrink-0" />
                  <input
                    type="text"
                    value={auditFilter}
                    onChange={(e) => setAuditFilter(e.target.value)}
                    placeholder="Filter log by action, user, or target..."
                    className="flex-1 bg-transparent text-xs text-[#f2f3f5] outline-none placeholder-[#6d737b]"
                  />
                </div>

                {filteredLogs.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[#949ba4]">
                    No audit log entries recorded yet.
                  </div>
                ) : (
                  <div className="divide-y divide-[#3f4147]/50 border-t border-b border-[#3f4147]/50">
                    {filteredLogs.map((entry) => {
                      const actor = users[entry.actorId]?.username || entry.actorId;
                      return (
                        <div key={entry.id} className="py-2.5 flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <Activity className="w-3.5 h-3.5 text-[#f0b232] shrink-0" />
                              <span className="font-semibold text-[#f2f3f5]">{actor}</span>
                              <span className="font-mono text-[11px] text-[#5865f2]">
                                {entry.action}
                              </span>
                              <span className="text-[#dbdee1] font-medium truncate">
                                {entry.target}
                              </span>
                            </div>
                            {entry.details && (
                              <div className="text-[11px] text-[#949ba4] pl-5 truncate">
                                {entry.details}
                              </div>
                            )}
                          </div>
                          <span className="text-[10px] font-mono tabular-nums text-[#6d737b] whitespace-nowrap shrink-0">
                            {formatAuditTime(entry.createdAt)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
