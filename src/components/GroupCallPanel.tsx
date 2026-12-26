import { useEffect, useState } from 'react';
import {
  Headphones,
  HeadphoneOff,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  PhoneCall,
  PhoneOff,
} from 'lucide-react';
import {
  STREAM_PRESETS,
  type ActiveCall,
  type ActiveStream,
  type StreamPreset,
  type UserProfile,
  type VoiceParticipant,
} from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';
import { StreamViewerPanel } from './StreamViewerPanel.tsx';

interface GroupCallPanelProps {
  call: ActiveCall;
  streams: ActiveStream[];
  users: Record<string, UserProfile>;
  voiceStates: Record<string, VoiceParticipant>;
  onlineUserIds: string[];
  currentUserId: string;
  isSharingScreen: boolean;
  localScreenStream: MediaStream | null;
  remoteScreenStreams: Record<string, MediaStream>;
  onJoin: () => void;
  onLeave: () => void;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onStartScreenShare: (preset: StreamPreset) => void;
  onStopScreenShare: () => void;
  onWatchStream: (channelId: string, streamerId: string) => void;
  onUnwatchStream: (channelId: string, streamerId: string) => void;
}

function formatDuration(startedAtIso: string, nowMs: number): string {
  const sec = Math.max(0, Math.floor((nowMs - new Date(startedAtIso).getTime()) / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function GroupCallPanel({
  call,
  streams,
  users,
  voiceStates,
  onlineUserIds,
  currentUserId,
  isSharingScreen,
  localScreenStream,
  remoteScreenStreams,
  onJoin,
  onLeave,
  onToggleMute,
  onToggleDeafen,
  onStartScreenShare,
  onStopScreenShare,
  onWatchStream,
  onUnwatchStream,
}: GroupCallPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [presetId, setPresetId] = useState('1080p60');
  const isJoined = call.participantIds.includes(currentUserId);
  const myVoice = voiceStates[currentUserId];

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const handleToggleShare = () => {
    if (isSharingScreen) {
      onStopScreenShare();
      return;
    }
    const preset = STREAM_PRESETS.find((p) => p.id === presetId) || STREAM_PRESETS[2];
    onStartScreenShare(preset);
  };

  return (
    <section
      aria-label="Active voice call"
      className="bg-[#1e1f22] border-b border-[#141517] px-5 py-4 shrink-0"
    >
      <div className="flex flex-col items-center gap-4">
        {/* Call status & duration */}
        <div className="flex items-center gap-2 text-xs text-[#949ba4]">
          <PhoneCall className="w-3.5 h-3.5 text-[#23a55a]" />
          <span className="font-medium text-[#f2f3f5]">
            Voice Call · {call.participantIds.length}{' '}
            {call.participantIds.length === 1 ? 'participant' : 'participants'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {formatDuration(call.startedAt, nowMs)}
          </span>
        </div>

        {/* Active Screen Streams */}
        {streams.length > 0 && (
          <StreamViewerPanel
            streams={streams}
            users={users}
            currentUserId={currentUserId}
            localScreenStream={localScreenStream}
            remoteScreenStreams={remoteScreenStreams}
            onStopLocalStream={onStopScreenShare}
            onWatchStream={onWatchStream}
            onUnwatchStream={onUnwatchStream}
          />
        )}

        {/* Participant stage */}
        <div className="flex flex-wrap items-center justify-center gap-4">
          {call.participantIds.map((uid) => {
            const u = users[uid];
            if (!u) return null;
            const vs = voiceStates[uid];
            return (
              <div key={uid} className="flex flex-col items-center gap-1.5 w-20">
                <div className="relative">
                  <Avatar
                    user={u}
                    size="xl"
                    speaking={!!vs?.speaking && !vs?.muted}
                    isOnline={onlineUserIds.includes(uid)}
                  />
                  {vs?.deafened ? (
                    <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#2b2d31] border-2 border-[#1e1f22] flex items-center justify-center text-[#f23f43]">
                      <HeadphoneOff className="w-3 h-3" />
                    </span>
                  ) : vs?.muted ? (
                    <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#2b2d31] border-2 border-[#1e1f22] flex items-center justify-center text-[#f23f43]">
                      <MicOff className="w-3 h-3" />
                    </span>
                  ) : null}
                </div>
                <span className="text-xs font-medium text-[#dbdee1] truncate w-full text-center">
                  {u.username}
                </span>
              </div>
            );
          })}
        </div>

        {/* Mic + Speaker + Screen Share + Leave (NO Push-to-Talk) */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {isJoined ? (
            <>
              <button
                type="button"
                onClick={onToggleMute}
                title={myVoice?.muted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  myVoice?.muted
                    ? 'bg-white text-[#1e1f22] hover:bg-[#dbdee1]'
                    : 'bg-[#35373c] text-[#f2f3f5] hover:bg-[#404249]'
                }`}
              >
                {myVoice?.muted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={onToggleDeafen}
                title={myVoice?.deafened ? 'Undeafen speaker' : 'Deafen speaker'}
                className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                  myVoice?.deafened
                    ? 'bg-white text-[#1e1f22] hover:bg-[#dbdee1]'
                    : 'bg-[#35373c] text-[#f2f3f5] hover:bg-[#404249]'
                }`}
              >
                {myVoice?.deafened ? (
                  <HeadphoneOff className="w-4 h-4" />
                ) : (
                  <Headphones className="w-4 h-4" />
                )}
              </button>

              {!isSharingScreen && (
                <select
                  value={presetId}
                  onChange={(e) => setPresetId(e.target.value)}
                  aria-label="Stream resolution"
                  className="h-10 px-2.5 rounded-full bg-[#2b2d31] text-xs text-[#dbdee1] outline-none focus:ring-1 focus:ring-[#5865f2]"
                >
                  {STREAM_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={handleToggleShare}
                title={isSharingScreen ? 'Stop screen stream' : 'Share screen'}
                className={`h-10 px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  isSharingScreen
                    ? 'bg-[#f23f43]/20 text-[#f23f43] hover:bg-[#f23f43] hover:text-white'
                    : 'bg-[#35373c] text-[#f2f3f5] hover:bg-[#404249]'
                }`}
              >
                {isSharingScreen ? (
                  <>
                    <MonitorX className="w-4 h-4" />
                    Stop Stream
                  </>
                ) : (
                  <>
                    <MonitorUp className="w-4 h-4" />
                    Share Screen
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onLeave}
                title="Leave call"
                className="w-10 h-10 rounded-full bg-[#f23f43] hover:bg-[#d8373b] text-white flex items-center justify-center transition-colors"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onJoin}
              className="px-4 py-2 rounded-full bg-[#23a55a] hover:bg-[#1e8f4d] text-white text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              Join Call
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
