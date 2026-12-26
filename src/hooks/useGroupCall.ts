import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ActiveCall,
  ClientEvent,
  StreamPreset,
  VoiceParticipant,
} from '../shared/types.ts';
import type { RtcSignalListener } from './useChatSocket.ts';

interface UseGroupCallArgs {
  activeUserId: string;
  activeCalls: Record<string, ActiveCall>;
  voiceStates: Record<string, VoiceParticipant>;
  muted: boolean;
  deafened: boolean;
  sendEvent: (event: ClientEvent) => void;
  registerRtcListener: (fn: RtcSignalListener | null) => void;
}

export type RtcStatus = 'idle' | 'waiting' | 'connecting' | 'connected';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
  iceCandidatePoolSize: 2,
};

// Optimize Opus SDP for low-latency voice (10ms frame ptime, in-band FEC / packet-loss concealment)
function tuneLowLatencyAudioSdp(sdp?: string): string | undefined {
  if (!sdp) return sdp;
  return sdp.replace(/a=fmtp:(\d+) (.*minptime=\d+.*)/g, (_m, pt, params) => {
    const cleaned = String(params)
      .replace(/minptime=\d+;?\s*/g, '')
      .replace(/useinbandfec=\d+;?\s*/g, '')
      .replace(/ptime=\d+;?\s*/g, '')
      .trim()
      .replace(/;$/, '');
    return `a=fmtp:${pt} ${cleaned};minptime=10;ptime=10;useinbandfec=1`;
  });
}

async function applyVideoPreset(sender: RTCRtpSender, preset: StreamPreset | null) {
  if (!preset) return;
  try {
    const params = sender.getParameters();
    if (!params.encodings || params.encodings.length === 0) {
      params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = preset.maxBitrate;
    params.encodings[0].maxFramerate = preset.fps;
    params.degradationPreference =
      preset.fps >= 60 ? 'maintain-framerate' : 'maintain-resolution';
    await sender.setParameters(params);
  } catch {
    // browser defaults apply if unsupported
  }
}

export function useGroupCall({
  activeUserId,
  activeCalls,
  voiceStates,
  muted,
  deafened,
  sendEvent,
  registerRtcListener,
}: UseGroupCallArgs) {
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [hasMic, setHasMic] = useState(false);
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Record<string, MediaStream>>({});
  const [rtcStatus, setRtcStatus] = useState<RtcStatus>('idle');
  const [connectedPeerCount, setConnectedPeerCount] = useState(0);

  const localMicStreamRef = useRef<MediaStream | null>(null);
  const localScreenRef = useRef<MediaStream | null>(null);
  const activeScreenPresetRef = useRef<StreamPreset | null>(null);

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const micSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const screenSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const audioElsRef = useRef<Map<string, HTMLAudioElement>>(new Map());

  // Perfect-negotiation glare guards + ICE buffering per peer
  const makingOfferRef = useRef<Map<string, boolean>>(new Map());
  const ignoreOfferRef = useRef<Map<string, boolean>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const speakingRef = useRef(false);
  const mutedRef = useRef(muted);
  const deafenedRef = useRef(deafened);
  const activeChannelRef = useRef<string | null>(null);
  const activeUserRef = useRef(activeUserId);

  useEffect(() => {
    activeUserRef.current = activeUserId;
  }, [activeUserId]);

  useEffect(() => {
    activeChannelRef.current = activeChannelId;
  }, [activeChannelId]);

  const recomputeRtcStatus = useCallback(() => {
    if (!activeChannelRef.current) {
      setRtcStatus('idle');
      setConnectedPeerCount(0);
      return;
    }
    const pcs = Array.from(peersRef.current.values());
    if (pcs.length === 0) {
      setRtcStatus('waiting');
      setConnectedPeerCount(0);
      return;
    }
    const connectedCount = pcs.filter(
      (pc) => pc.connectionState === 'connected' || pc.iceConnectionState === 'connected'
    ).length;
    setConnectedPeerCount(connectedCount);
    setRtcStatus(connectedCount > 0 ? 'connected' : 'connecting');
  }, []);

  const renegotiateWithPeer = useCallback(
    async (channelId: string, peerId: string, pc: RTCPeerConnection) => {
      try {
        makingOfferRef.current.set(peerId, true);
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        if (pc.signalingState !== 'stable') return;
        offer.sdp = tuneLowLatencyAudioSdp(offer.sdp);
        await pc.setLocalDescription(offer);
        sendEvent({
          type: 'rtc:signal',
          dmId: channelId,
          fromUserId: activeUserRef.current,
          toUserId: peerId,
          signal: { sdp: { type: offer.type, sdp: offer.sdp } },
        });
      } catch (err) {
        console.error('WebRTC renegotiation error:', err);
      } finally {
        makingOfferRef.current.set(peerId, false);
      }
    },
    [sendEvent]
  );

  // Hard mute: stop capturing mic completely and clear tracks with replaceTrack(null)
  // so zero packets are captured/sent and zero stopped transceivers leak.
  const stopMicCapture = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;

    if (localMicStreamRef.current) {
      localMicStreamRef.current.getTracks().forEach((t) => {
        t.enabled = false;
        t.stop();
      });
      localMicStreamRef.current = null;
    }

    micSendersRef.current.forEach((sender) => {
      sender.replaceTrack(null).catch(() => {});
    });

    setHasMic(false);
    if (speakingRef.current && activeUserRef.current) {
      speakingRef.current = false;
      sendEvent({ type: 'voice:update', userId: activeUserRef.current, speaking: false });
    }
  }, [sendEvent]);

  const startMicCapture = useCallback(async () => {
    if (mutedRef.current || deafenedRef.current) return null;
    if (localMicStreamRef.current) return localMicStreamRef.current;
    if (!navigator.mediaDevices?.getUserMedia) return null;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (mutedRef.current || deafenedRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return null;
      }

      localMicStreamRef.current = stream;
      setHasMic(true);

      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack && activeChannelRef.current) {
        for (const [peerId, pc] of peersRef.current.entries()) {
          const existingSender = micSendersRef.current.get(peerId);
          if (existingSender) {
            await existingSender.replaceTrack(audioTrack).catch(() => {});
          } else {
            const sender = pc.addTrack(audioTrack, stream);
            micSendersRef.current.set(peerId, sender);
            await renegotiateWithPeer(activeChannelRef.current, peerId, pc);
          }
        }
      }

      // Throttled 100ms speaking detector keeps main UI thread responsive
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      audioCtxRef.current = ctx;

      timerRef.current = window.setInterval(() => {
        if (document.hidden) return;
        if (!localMicStreamRef.current || mutedRef.current || deafenedRef.current) return;
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        const avg = sum / buf.length;
        const nowSpeaking = avg > 20;
        if (nowSpeaking !== speakingRef.current && activeUserRef.current) {
          speakingRef.current = nowSpeaking;
          sendEvent({
            type: 'voice:update',
            userId: activeUserRef.current,
            speaking: nowSpeaking,
          });
        }
      }, 100);

      return stream;
    } catch {
      setHasMic(false);
      return null;
    }
  }, [renegotiateWithPeer, sendEvent]);

  // Hard mute enforcement: capture ZERO mic audio while muted
  useEffect(() => {
    mutedRef.current = muted;
    if (muted) {
      stopMicCapture();
    } else if (activeChannelRef.current && !deafenedRef.current) {
      startMicCapture();
    }
  }, [muted, startMicCapture, stopMicCapture]);

  // Deafen enforcement: halt incoming audio playback/decoding immediately
  useEffect(() => {
    deafenedRef.current = deafened;
    audioElsRef.current.forEach((el) => {
      if (deafened) {
        el.muted = true;
        el.pause();
      } else {
        el.muted = false;
        el.play().catch(() => {});
      }
    });
    if (deafened) {
      stopMicCapture();
    }
  }, [deafened, stopMicCapture]);

  const stopScreenShare = useCallback(() => {
    const channelId = activeChannelRef.current;
    const screen = localScreenRef.current;
    if (screen) {
      screen.getTracks().forEach((t) => t.stop());
      localScreenRef.current = null;
    }
    activeScreenPresetRef.current = null;
    setLocalScreenStream(null);
    setIsSharingScreen(false);

    peersRef.current.forEach((pc, peerId) => {
      const sender = screenSendersRef.current.get(peerId);
      if (sender) {
        try {
          pc.removeTrack(sender);
        } catch {
          // ignore
        }
        screenSendersRef.current.delete(peerId);
        if (channelId) renegotiateWithPeer(channelId, peerId, pc);
      }
    });

    if (channelId && activeUserRef.current) {
      sendEvent({ type: 'stream:stop', channelId, userId: activeUserRef.current });
    }
  }, [renegotiateWithPeer, sendEvent]);

  const cleanupPeer = useCallback(
    (peerId: string) => {
      const pc = peersRef.current.get(peerId);
      if (pc) {
        pc.onicecandidate = null;
        pc.ontrack = null;
        pc.onconnectionstatechange = null;
        pc.oniceconnectionstatechange = null;
        pc.close();
        peersRef.current.delete(peerId);
      }
      micSendersRef.current.delete(peerId);
      screenSendersRef.current.delete(peerId);
      makingOfferRef.current.delete(peerId);
      ignoreOfferRef.current.delete(peerId);
      pendingCandidatesRef.current.delete(peerId);

      const audio = audioElsRef.current.get(peerId);
      if (audio) {
        audio.pause();
        audio.srcObject = null;
        audio.remove();
        audioElsRef.current.delete(peerId);
      }
      setRemoteScreenStreams((prev) => {
        if (!prev[peerId]) return prev;
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      recomputeRtcStatus();
    },
    [recomputeRtcStatus]
  );

  const stopAllMedia = useCallback(() => {
    stopMicCapture();
    if (localScreenRef.current) {
      localScreenRef.current.getTracks().forEach((t) => t.stop());
      localScreenRef.current = null;
    }
    activeScreenPresetRef.current = null;
    setLocalScreenStream(null);
    setIsSharingScreen(false);
    Array.from(peersRef.current.keys()).forEach(cleanupPeer);
    setRemoteScreenStreams({});
    setRtcStatus('idle');
    setConnectedPeerCount(0);
  }, [cleanupPeer, stopMicCapture]);

  const getOrCreatePeer = useCallback(
    (channelId: string, peerId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);

      // Attach mic track ONLY if unmuted and active
      if (!mutedRef.current && localMicStreamRef.current) {
        const audioTrack = localMicStreamRef.current.getAudioTracks()[0];
        if (audioTrack) {
          const sender = pc.addTrack(audioTrack, localMicStreamRef.current);
          micSendersRef.current.set(peerId, sender);
        }
      }

      // Attach active screen share track with bitrate/fps preset for late joiners too
      if (localScreenRef.current) {
        const videoTrack = localScreenRef.current.getVideoTracks()[0];
        if (videoTrack) {
          const sender = pc.addTrack(videoTrack, localScreenRef.current);
          screenSendersRef.current.set(peerId, sender);
          void applyVideoPreset(sender, activeScreenPresetRef.current);
        }
      }

      pc.onconnectionstatechange = recomputeRtcStatus;
      pc.oniceconnectionstatechange = recomputeRtcStatus;

      pc.onicecandidate = (ev) => {
        if (ev.candidate && activeUserRef.current) {
          sendEvent({
            type: 'rtc:signal',
            dmId: channelId,
            fromUserId: activeUserRef.current,
            toUserId: peerId,
            signal: { candidate: ev.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (ev) => {
        const remoteStream = ev.streams[0] || new MediaStream([ev.track]);

        if (ev.track.kind === 'audio') {
          let audio = audioElsRef.current.get(peerId);
          if (!audio) {
            audio = document.createElement('audio');
            audio.autoplay = true;
            audio.setAttribute('playsinline', '');
            document.body.appendChild(audio);
            audioElsRef.current.set(peerId, audio);
          }
          audio.srcObject = remoteStream;
          audio.muted = deafenedRef.current;
          if (deafenedRef.current) audio.pause();
          else audio.play().catch(() => {});
        } else if (ev.track.kind === 'video') {
          setRemoteScreenStreams((prev) => ({ ...prev, [peerId]: remoteStream }));
          ev.track.onended = () => {
            setRemoteScreenStreams((prev) => {
              if (!prev[peerId]) return prev;
              const next = { ...prev };
              delete next[peerId];
              return next;
            });
          };
        }
      };

      peersRef.current.set(peerId, pc);
      recomputeRtcStatus();
      return pc;
    },
    [recomputeRtcStatus, sendEvent]
  );

  // Incoming WebRTC SDP/ICE signaling with perfect-negotiation glare handling + ICE queuing
  useEffect(() => {
    const onSignal: RtcSignalListener = async (channelId, fromUserId, signal) => {
      if (activeChannelRef.current !== channelId || fromUserId === activeUserRef.current) return;
      const pc = getOrCreatePeer(channelId, fromUserId);
      const polite = activeUserRef.current > fromUserId;

      try {
        if (signal.sdp) {
          const isOffer = signal.sdp.type === 'offer';
          const makingOffer = !!makingOfferRef.current.get(fromUserId);
          const offerCollision = isOffer && (makingOffer || pc.signalingState !== 'stable');

          ignoreOfferRef.current.set(fromUserId, !polite && offerCollision);
          if (ignoreOfferRef.current.get(fromUserId)) {
            return;
          }

          if (offerCollision && polite) {
            await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
          }

          const sdpDesc: RTCSessionDescriptionInit = {
            type: signal.sdp.type,
            sdp: tuneLowLatencyAudioSdp(signal.sdp.sdp),
          };
          await pc.setRemoteDescription(new RTCSessionDescription(sdpDesc));

          // Flush queued ICE candidates once remote description is ready
          const queued = pendingCandidatesRef.current.get(fromUserId) || [];
          pendingCandidatesRef.current.delete(fromUserId);
          for (const cand of queued) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }

          if (isOffer) {
            const answer = await pc.createAnswer();
            answer.sdp = tuneLowLatencyAudioSdp(answer.sdp);
            await pc.setLocalDescription(answer);
            sendEvent({
              type: 'rtc:signal',
              dmId: channelId,
              fromUserId: activeUserRef.current,
              toUserId: fromUserId,
              signal: { sdp: { type: answer.type, sdp: answer.sdp } },
            });
          }
        } else if (signal.candidate) {
          const cand = signal.candidate as RTCIceCandidateInit;
          if (pc.remoteDescription && pc.remoteDescription.type) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch (err) {
              if (!ignoreOfferRef.current.get(fromUserId)) {
                console.error('ICE candidate error:', err);
              }
            }
          } else {
            const buf = pendingCandidatesRef.current.get(fromUserId) || [];
            buf.push(cand);
            pendingCandidatesRef.current.set(fromUserId, buf);
          }
        }
      } catch (err) {
        console.error('WebRTC signal error:', err);
      }
    };

    registerRtcListener(onSignal);
    return () => registerRtcListener(null);
  }, [getOrCreatePeer, registerRtcListener, sendEvent]);

  // Synchronize peer connections with everyone in the same voice/stage/call room
  useEffect(() => {
    if (!activeChannelId) return;

    const myVoice = voiceStates[activeUserId];
    if (!myVoice || myVoice.channelId !== activeChannelId) {
      return;
    }

    const remoteIds = Object.values(voiceStates)
      .filter((vs) => vs.channelId === activeChannelId && vs.userId !== activeUserId)
      .map((vs) => vs.userId);

    for (const existingPeerId of Array.from(peersRef.current.keys())) {
      if (!remoteIds.includes(existingPeerId)) {
        cleanupPeer(existingPeerId);
      }
    }

    remoteIds.forEach((peerId) => {
      if (peersRef.current.has(peerId)) return;
      const pc = getOrCreatePeer(activeChannelId, peerId);
      if (activeUserId < peerId) {
        renegotiateWithPeer(activeChannelId, peerId, pc);
      }
    });

    recomputeRtcStatus();
  }, [
    activeChannelId,
    activeUserId,
    cleanupPeer,
    getOrCreatePeer,
    recomputeRtcStatus,
    renegotiateWithPeer,
    voiceStates,
  ]);

  const startOrJoinCall = useCallback(
    (dmId: string) => {
      if (!activeUserId) return;
      stopAllMedia();
      setActiveChannelId(dmId);
      setRtcStatus('waiting');
      const exists = !!activeCalls[dmId];
      // Joins HARD MUTED with speaker active; mic is NOT captured until user unmutes
      sendEvent({
        type: exists ? 'call:join' : 'call:start',
        dmId,
        userId: activeUserId,
      });
    },
    [activeCalls, activeUserId, sendEvent, stopAllMedia]
  );

  const joinVoiceChannel = useCallback(
    (channelId: string) => {
      if (!activeUserId) return;
      stopAllMedia();
      setActiveChannelId(channelId);
      setRtcStatus('waiting');
      sendEvent({ type: 'voice:join', channelId, userId: activeUserId });
    },
    [activeUserId, sendEvent, stopAllMedia]
  );

  const leaveVoiceOrCall = useCallback(() => {
    const chId = activeChannelRef.current;
    const isDmCall = chId ? !!activeCalls[chId] : false;
    stopAllMedia();
    setActiveChannelId(null);
    if (chId && activeUserRef.current) {
      if (isDmCall) {
        sendEvent({ type: 'call:leave', dmId: chId, userId: activeUserRef.current });
      } else {
        sendEvent({ type: 'voice:leave', userId: activeUserRef.current });
      }
    }
  }, [activeCalls, sendEvent, stopAllMedia]);

  const startScreenShare = useCallback(
    async (preset: StreamPreset) => {
      const channelId = activeChannelRef.current;
      if (!channelId || !activeUserRef.current) return;
      if (!navigator.mediaDevices?.getDisplayMedia) return;

      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: preset.width, max: preset.width },
            height: { ideal: preset.height, max: preset.height },
            frameRate: { ideal: preset.fps, max: preset.fps },
          },
          audio: false,
        });

        const videoTrack = displayStream.getVideoTracks()[0];
        if (!videoTrack) return;
        videoTrack.contentHint = preset.fps >= 60 ? 'motion' : 'detail';
        videoTrack.onended = () => {
          stopScreenShare();
        };

        const settings = videoTrack.getSettings();
        localScreenRef.current = displayStream;
        activeScreenPresetRef.current = preset;
        setLocalScreenStream(displayStream);
        setIsSharingScreen(true);

        for (const [peerId, pc] of peersRef.current.entries()) {
          const prevSender = screenSendersRef.current.get(peerId);
          if (prevSender) {
            await prevSender.replaceTrack(videoTrack).catch(() => {});
            await applyVideoPreset(prevSender, preset);
          } else {
            const sender = pc.addTrack(videoTrack, displayStream);
            screenSendersRef.current.set(peerId, sender);
            await applyVideoPreset(sender, preset);
            await renegotiateWithPeer(channelId, peerId, pc);
          }
        }

        sendEvent({
          type: 'stream:start',
          channelId,
          userId: activeUserRef.current,
          width: settings.width || preset.width,
          height: settings.height || preset.height,
          fps: Math.round(settings.frameRate || preset.fps),
        });
      } catch {
        // user cancelled screen picker
      }
    },
    [renegotiateWithPeer, sendEvent, stopScreenShare]
  );

  useEffect(() => {
    const onPageHide = () => {
      stopAllMedia();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      stopAllMedia();
    };
  }, [stopAllMedia]);

  return {
    joinedChannelId: activeChannelId,
    joinedDmId: activeChannelId && activeCalls[activeChannelId] ? activeChannelId : null,
    hasMic,
    isSharingScreen,
    localScreenStream,
    remoteScreenStreams,
    rtcStatus,
    connectedPeerCount,
    startOrJoinCall,
    joinVoiceChannel,
    leaveCall: leaveVoiceOrCall,
    startScreenShare,
    stopScreenShare,
  };
}
