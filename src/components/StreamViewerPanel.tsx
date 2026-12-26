import { useEffect, useRef, useState } from 'react';
import { Eye, Maximize2, MonitorX } from 'lucide-react';
import type { ActiveStream, UserProfile } from '../shared/types.ts';

interface StreamViewerPanelProps {
  streams: ActiveStream[];
  users: Record<string, UserProfile>;
  currentUserId: string;
  localScreenStream: MediaStream | null;
  remoteScreenStreams: Record<string, MediaStream>;
  onStopLocalStream: () => void;
  onWatchStream: (channelId: string, streamerId: string) => void;
  onUnwatchStream: (channelId: string, streamerId: string) => void;
}

function VideoTile({
  stream,
  media,
  streamerName,
  isSelf,
  onStop,
  onWatch,
  onUnwatch,
  isWatching,
}: {
  stream: ActiveStream;
  media?: MediaStream | null;
  streamerName: string;
  isSelf: boolean;
  isWatching: boolean;
  onStop: () => void;
  onWatch: () => void;
  onUnwatch: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [mobileSaver, setMobileSaver] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (media && (isSelf || isWatching)) {
      el.srcObject = media;
      el.play().catch(() => {});
    } else {
      el.pause();
      el.srcObject = null;
    }
    return () => {
      if (el) {
        el.pause();
        el.srcObject = null;
      }
    };
  }, [media, isSelf, isWatching]);

  // Apply adaptive track constraints when Saver mode is toggled on mobile remote streams
  useEffect(() => {
    if (isSelf || !media) return;
    const track = media.getVideoTracks()[0];
    if (!track || typeof track.applyConstraints !== 'function') return;
    const constraints: MediaTrackConstraints = mobileSaver
      ? { width: { max: 960 }, height: { max: 540 }, frameRate: { max: 30 } }
      : { width: { max: stream.width }, height: { max: stream.height }, frameRate: { max: stream.fps } };
    track.applyConstraints(constraints).catch(() => {});
  }, [isSelf, media, mobileSaver, stream.width, stream.height, stream.fps]);

  const handleFullscreen = () => {
    videoRef.current?.requestFullscreen?.().catch(() => {});
  };

  return (
    <div className="rounded-lg overflow-hidden bg-[#111214] border border-[#2b2d31] w-full max-w-2xl">
      <div className="relative aspect-video max-h-[45vh] md:max-h-none bg-black flex items-center justify-center">
        {media && (isSelf || isWatching) ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted={isSelf}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="text-center space-y-2 p-4">
            <p className="text-sm font-medium text-[#f2f3f5]">{streamerName} is streaming</p>
            <p className="text-xs text-[#949ba4] font-mono tabular-nums">
              {stream.width}×{stream.height} · {stream.fps} fps
            </p>
            {!isSelf && (
              <button
                type="button"
                onClick={onWatch}
                className="px-3.5 py-2 md:py-1.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium"
              >
                Watch Stream
              </button>
            )}
          </div>
        )}
      </div>

      <div className="px-3 py-2 flex items-center justify-between gap-2 bg-[#1e1f22] text-xs">
        <div className="flex items-center gap-1.5 md:gap-2 min-w-0 text-[#dbdee1]">
          <span className="font-semibold truncate">{streamerName}</span>
          <span aria-hidden="true" className="text-[#6d737b]">·</span>
          <span className="font-mono tabular-nums text-[#949ba4] shrink-0">
            {!isSelf && mobileSaver ? 'Saver' : `${stream.height}p${stream.fps}`}
          </span>
          <span aria-hidden="true" className="text-[#6d737b]">·</span>
          <span className="inline-flex items-center gap-1 text-[#949ba4] font-mono tabular-nums shrink-0">
            <Eye className="w-3.5 h-3.5" />
            {stream.viewerIds.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isSelf && media && isWatching && (
            <button
              type="button"
              onClick={() => setMobileSaver((s) => !s)}
              title={
                mobileSaver
                  ? 'Adaptive saver active (lower heat & RAM). Tap for Full quality.'
                  : 'Full stream quality active. Tap for Adaptive saver.'
              }
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                mobileSaver
                  ? 'bg-[#23a55a]/15 text-[#23a55a] hover:bg-[#23a55a]/25'
                  : 'bg-[#35373c] text-[#dbdee1] hover:bg-[#404249]'
              }`}
            >
              {mobileSaver ? 'Saver' : 'Full'}
            </button>
          )}
          {media && (isSelf || isWatching) && (
            <button
              type="button"
              onClick={handleFullscreen}
              title="Fullscreen"
              className="p-1.5 md:p-1 rounded text-[#949ba4] hover:text-white hover:bg-[#35373c]"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
          {isSelf ? (
            <button
              type="button"
              onClick={onStop}
              className="px-2 py-1 rounded bg-[#f23f43]/15 hover:bg-[#f23f43] text-[#f23f43] hover:text-white font-medium flex items-center gap-1 transition-colors"
            >
              <MonitorX className="w-3 h-3" />
              Stop
            </button>
          ) : isWatching ? (
            <button
              type="button"
              onClick={onUnwatch}
              className="px-2 py-1 rounded bg-[#35373c] hover:bg-[#404249] text-[#dbdee1] font-medium"
            >
              Hide
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function StreamViewerPanel({
  streams,
  users,
  currentUserId,
  localScreenStream,
  remoteScreenStreams,
  onStopLocalStream,
  onWatchStream,
  onUnwatchStream,
}: StreamViewerPanelProps) {
  if (streams.length === 0) return null;

  return (
    <div className="w-full flex flex-wrap justify-center gap-3">
      {streams.map((stream) => {
        const isSelf = stream.userId === currentUserId;
        const media = isSelf ? localScreenStream : remoteScreenStreams[stream.userId];
        const isWatching = stream.viewerIds.includes(currentUserId);
        return (
          <VideoTile
            key={stream.key}
            stream={stream}
            media={media}
            streamerName={users[stream.userId]?.username || 'Unknown'}
            isSelf={isSelf}
            isWatching={isWatching}
            onStop={onStopLocalStream}
            onWatch={() => onWatchStream(stream.channelId, stream.userId)}
            onUnwatch={() => onUnwatchStream(stream.channelId, stream.userId)}
          />
        );
      })}
    </div>
  );
}
