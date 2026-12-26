import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { Server } from '../shared/types.ts';

const APP_ICON_URL = '/assets/aistudio/Gemini_Generated_Image_03caabb09a644abe_1ea90b0f.jpeg';

interface ServerBarProps {
  servers: Server[];
  activeView: 'home' | 'server';
  activeServerId: string | null;
  unreadByServer: Record<string, number>;
  onSelectHome: () => void;
  onSelectServer: (serverId: string) => void;
  onOpenCreateJoin: () => void;
}

function ServerIconItem({
  server,
  active,
  unreadCount,
  onClick,
}: {
  server: Server;
  active: boolean;
  unreadCount: number;
  onClick: () => void;
}) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [server.iconUrl]);

  return (
    <div className="relative group flex items-center justify-center w-full">
      {/* Left active/unread indicator */}
      <span
        aria-hidden="true"
        className={`absolute left-0 w-1 bg-white rounded-r-full transition-all duration-150 ${
          active
            ? 'h-10 opacity-100'
            : unreadCount > 0
            ? 'h-2 opacity-100 group-hover:h-5'
            : 'h-0 opacity-0 group-hover:h-5 group-hover:opacity-100'
        }`}
      />
      <button
        type="button"
        onClick={onClick}
        title={server.name}
        className={`relative w-12 h-12 flex items-center justify-center font-semibold text-sm text-white transition-all duration-150 overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2] ${
          active ? 'rounded-[16px]' : 'rounded-[24px] hover:rounded-[16px]'
        }`}
        style={{
          backgroundColor: server.iconUrl && !imgErr ? '#2b2d31' : server.iconColor,
        }}
      >
        {server.iconUrl && !imgErr ? (
          <img
            src={server.iconUrl}
            alt={server.name}
            referrerPolicy="no-referrer"
            onError={() => setImgErr(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{server.initials}</span>
        )}
      </button>

      {unreadCount > 0 && !active && (
        <span className="pointer-events-none absolute -bottom-0.5 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#f23f43] text-white text-[10px] font-bold flex items-center justify-center border-2 border-[#1e1f22] tabular-nums">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      )}
    </div>
  );
}

export function ServerBar({
  servers,
  activeView,
  activeServerId,
  unreadByServer,
  onSelectHome,
  onSelectServer,
  onOpenCreateJoin,
}: ServerBarProps) {
  return (
    <nav
      aria-label="Servers"
      className="w-[68px] md:w-[72px] shrink-0 bg-[#1e1f22] flex flex-col items-center py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] gap-2 select-none overflow-y-auto scrollbar-thin"
    >
      {/* Home / Direct Messages */}
      <div className="relative group flex items-center justify-center w-full">
        <span
          aria-hidden="true"
          className={`absolute left-0 w-1 bg-white rounded-r-full transition-all duration-150 ${
            activeView === 'home'
              ? 'h-10 opacity-100'
              : 'h-0 opacity-0 group-hover:h-5 group-hover:opacity-100'
          }`}
        />
        <button
          type="button"
          onClick={onSelectHome}
          title="Voxcord — Direct Messages & Friends"
          className={`w-12 h-12 overflow-hidden flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2] ${
            activeView === 'home'
              ? 'rounded-[16px] ring-2 ring-[#5865f2] bg-[#14171a]'
              : 'rounded-[24px] bg-[#14171a] hover:rounded-[16px] hover:ring-2 hover:ring-[#5865f2]/60'
          }`}
        >
          <img
            src={APP_ICON_URL}
            alt="Voxcord"
            className="w-full h-full object-cover"
          />
        </button>
      </div>

      <div className="w-8 h-[2px] rounded-full bg-[#35363c] my-0.5 shrink-0" />

      {/* Server Icons */}
      <div className="flex flex-col items-center gap-2 w-full">
        {servers.map((server) => (
          <ServerIconItem
            key={server.id}
            server={server}
            active={activeView === 'server' && activeServerId === server.id}
            unreadCount={unreadByServer[server.id] || 0}
            onClick={() => onSelectServer(server.id)}
          />
        ))}
      </div>

      {/* Add / Join Server */}
      <button
        type="button"
        onClick={onOpenCreateJoin}
        title="Create or Join a Server"
        className="w-12 h-12 shrink-0 rounded-[24px] bg-[#313338] text-[#23a55a] hover:bg-[#23a55a] hover:text-white hover:rounded-[16px] flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#23a55a]"
      >
        <Plus className="w-6 h-6" />
      </button>
    </nav>
  );
}
