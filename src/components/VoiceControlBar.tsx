import { useState } from 'react';
import { MonitorUp, MonitorX, PhoneOff, Radio } from 'lucide-react';
import { STREAM_PRESETS, type StreamPreset, type VoiceParticipant } from '../shared/types.ts';

interface VoiceControlBarProps {
  channelName: string;
  serverName: string;
  voiceState: VoiceParticipant;
  isSharingScreen: boolean;
  canStreamVideo?: boolean;
  canStreamHighRes?: boolean;
  onStartScreenShare: (preset: StreamPreset) => void;
  onStopScreenShare: () => void;
  onDisconnect: () => void;
}

export function VoiceControlBar({
  channelName,
  serverName,
  voiceState,
  isSharingScreen,
  canStreamVideo = true,
  canStreamHighRes = true,
  onStartScreenShare,
  onStopScreenShare,
  onDisconnect,
}: VoiceControlBarProps) {
  const availablePresets = canStreamHighRes
    ? STREAM_PRESETS
    : STREAM_PRESETS.filter((p) => p.fps < 60 && p.height <= 1080);

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    availablePresets[availablePresets.length - 1]?.id || STREAM_PRESETS[0].id
  );

  const handleToggleShare = () => {
    if (isSharingScreen) {
      onStopScreenShare();
      return;
    }
    if (!canStreamVideo) return;
    const preset =
      availablePresets.find((p) => p.id === selectedPresetId) || availablePresets[0];
    onStartScreenShare(preset);
  };

  return (
    <div className="bg-[#232428] border-t border-[#1e1f22] px-3 py-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#23a55a]">
            <Radio className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {voiceState.deafened
                ? 'Deafened'
                : voiceState.muted
                ? 'Connected (Mic Muted)'
                : 'Voice Connected'}
            </span>
          </div>
          <div className="text-[11px] text-[#949ba4] truncate mt-0.5">
            {channelName} / {serverName}
          </div>
        </div>

        <button
          type="button"
          onClick={onDisconnect}
          title="Disconnect"
          className="p-1.5 rounded text-[#dbdee1] hover:bg-[#35373c] hover:text-[#f23f43] transition-colors shrink-0"
        >
          <PhoneOff className="w-4 h-4" />
        </button>
      </div>

      {/* Screen share preset & toggle (no PTT) */}
      {(isSharingScreen || canStreamVideo) && (
        <div className="flex items-center gap-1.5">
          {!isSharingScreen && (
            <select
              value={availablePresets.some((p) => p.id === selectedPresetId) ? selectedPresetId : availablePresets[0]?.id}
              onChange={(e) => setSelectedPresetId(e.target.value)}
              aria-label="Stream quality"
              className="flex-1 min-w-0 bg-[#1e1f22] text-[11px] text-[#dbdee1] rounded px-1.5 py-1 outline-none focus:ring-1 focus:ring-[#5865f2]"
            >
              {availablePresets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleToggleShare}
            className={`px-2 py-1 rounded text-[11px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 ${
              isSharingScreen
                ? 'w-full bg-[#f23f43]/20 text-[#f23f43] hover:bg-[#f23f43] hover:text-white'
                : 'bg-[#35373c] text-[#dbdee1] hover:bg-[#404249]'
            }`}
          >
            {isSharingScreen ? (
              <>
                <MonitorX className="w-3.5 h-3.5" />
                Stop Stream
              </>
            ) : (
              <>
                <MonitorUp className="w-3.5 h-3.5" />
                Share
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
