import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type ReactNode } from 'react';
import {
  ChevronLeft,
  Hash,
  Lock,
  Mic,
  Paperclip,
  PhoneCall,
  PhoneOff,
  Pin,
  Send,
  Settings,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { Attachment, Message, Role, UserProfile } from '../shared/types.ts';
import { MessageItem } from './MessageItem.tsx';

interface ChatAreaProps {
  channelId: string;
  channelName: string;
  channelTopic: string;
  announcement?: string;
  isDm?: boolean;
  isGroupDm?: boolean;
  isHidden?: boolean;
  groupAvatarUrl?: string;
  messages: Message[];
  users: Record<string, UserProfile>;
  mentionableUsers: UserProfile[];
  roles?: Role[];
  memberRoleMap?: Record<string, string[]>;
  currentUserId: string;
  connected: boolean;
  canSendMessages?: boolean;
  canAttachMedia?: boolean;
  canSendVoiceMessages?: boolean;
  canMentionEveryone?: boolean;
  canEditAnyMessage?: boolean;
  canDeleteAnyMessage?: boolean;
  canPinMessages?: boolean;
  onOpenAddMembers?: () => void;
  onOpenGroupSettings?: () => void;
  hasActiveCall?: boolean;
  inCall?: boolean;
  onStartOrJoinCall?: () => void;
  onLeaveCall?: () => void;
  callPanel?: ReactNode;
  onSendMessage: (content: string, replyToId?: string, attachments?: Attachment[]) => void;
  onEditMessage: (messageId: string, content: string) => void;
  onDeleteMessage: (messageId: string) => void;
  onReactMessage: (messageId: string, emoji: string) => void;
  onTogglePin: (messageId: string, pinned: boolean) => void;
  onClickAuthor?: (userId: string) => void;
  onOpenMobileNav?: () => void;
}

export function ChatArea({
  channelId,
  channelName,
  channelTopic,
  announcement,
  isDm = false,
  isGroupDm = false,
  isHidden = false,
  groupAvatarUrl,
  messages,
  users,
  mentionableUsers,
  roles = [],
  memberRoleMap = {},
  currentUserId,
  connected,
  canSendMessages = true,
  canAttachMedia = true,
  canSendVoiceMessages = true,
  canMentionEveryone = true,
  canEditAnyMessage = false,
  canDeleteAnyMessage = false,
  canPinMessages = true,
  onOpenAddMembers,
  onOpenGroupSettings,
  hasActiveCall,
  inCall,
  onStartOrJoinCall,
  onLeaveCall,
  callPanel,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onReactMessage,
  onTogglePin,
  onClickAuthor,
  onOpenMobileNav,
}: ChatAreaProps) {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [showPins, setShowPins] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(60);

  // Voice-note recording state (explicit user press only; releases all mic resources immediately)
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordLevels, setRecordLevels] = useState<number[]>(() => Array(18).fill(0.15));
  const [uploadingVoice, setUploadingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mentionTimerRef = useRef<number | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordAudioCtxRef = useRef<AudioContext | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordLevelTimerRef = useRef<number | null>(null);
  const recordMimeRef = useRef<string>('audio/webm');
  const shouldSendOnStopRef = useRef(false);

  const releaseRecorderResources = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recordLevelTimerRef.current !== null) {
      window.clearInterval(recordLevelTimerRef.current);
      recordLevelTimerRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop());
      recordStreamRef.current = null;
    }
    if (recordAudioCtxRef.current) {
      recordAudioCtxRef.current.close().catch(() => {});
      recordAudioCtxRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    shouldSendOnStopRef.current = false;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
      } catch {
        // ignore stop errors on already-closed recorder
      }
    }
    recordChunksRef.current = [];
    releaseRecorderResources();
    setRecordLevels(Array(18).fill(0.15));
  }, [releaseRecorderResources]);

  const sendVoiceRecording = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    shouldSendOnStopRef.current = true;
    try {
      rec.stop();
    } catch {
      shouldSendOnStopRef.current = false;
      recordChunksRef.current = [];
      releaseRecorderResources();
    }
  }, [releaseRecorderResources]);

  const startVoiceRecording = async () => {
    if (!canSendMessages || !canSendVoiceMessages || isRecording || uploadingVoice) return;
    setVoiceError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Voice recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      recordStreamRef.current = stream;
      recordChunksRef.current = [];
      shouldSendOnStopRef.current = false;

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
      const chosenMime = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      recordMimeRef.current = chosenMime || 'audio/webm';

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const sendNow = shouldSendOnStopRef.current;
        shouldSendOnStopRef.current = false;
        const mimeType = (recorder.mimeType || recordMimeRef.current).split(';')[0] || 'audio/webm';
        const chunks = recordChunksRef.current;
        recordChunksRef.current = [];
        releaseRecorderResources();
        setRecordLevels(Array(18).fill(0.15));

        if (!sendNow || chunks.length === 0) return;

        setUploadingVoice(true);
        try {
          const blob = new Blob(chunks, { type: mimeType });
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          const ext = mimeType.includes('ogg')
            ? 'ogg'
            : mimeType.includes('mp4')
            ? 'mp4'
            : mimeType.includes('wav')
            ? 'wav'
            : 'webm';
          const res = await fetch('/api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: `voice-note-${Date.now()}.${ext}`,
              mimeType,
              dataUrl,
            }),
          });
          if (!res.ok) {
            setVoiceError('Could not upload voice message (max 5 MB).');
            return;
          }
          const att = (await res.json()) as Attachment;
          onSendMessage('', replyTo?.id, [att]);
          setReplyTo(null);
        } catch {
          setVoiceError('Failed to send voice message.');
        } finally {
          setUploadingVoice(false);
        }
      };

      // Live waveform analyser sampled at 100ms (low CPU, no RAF loop)
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          recordAudioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          recordLevelTimerRef.current = window.setInterval(() => {
            analyser.getByteFrequencyData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) sum += data[i];
            const level = Math.min(1, Math.max(0.12, sum / (data.length * 140)));
            setRecordLevels((prev) => [...prev.slice(1), level]);
          }, 100);
        }
      } catch {
        // Fallback waveform animation still runs smoothly even if Web Audio analyser fails
      }

      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      releaseRecorderResources();
      setVoiceError('Microphone access denied.');
    }
  };

  useEffect(() => {
    return () => {
      if (mentionTimerRef.current) window.clearTimeout(mentionTimerRef.current);
      cancelVoiceRecording();
    };
  }, [cancelVoiceRecording]);

  const pinnedMessages = useMemo(() => messages.filter((m) => m.pinned), [messages]);
  const msgMap = useMemo(() => {
    const map: Record<string, Message> = {};
    for (const m of messages) map[m.id] = m;
    return map;
  }, [messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [channelId, messages.length]);

  useEffect(() => {
    setReplyTo(null);
    setShowPins(false);
    setMentionQuery(null);
    setVisibleCount(60);
    setVoiceError(null);
    cancelVoiceRecording();
  }, [channelId, cancelVoiceRecording]);

  const visibleMessages = useMemo(
    () => (messages.length > visibleCount ? messages.slice(messages.length - visibleCount) : messages),
    [messages, visibleCount]
  );
  const hiddenCount = messages.length - visibleMessages.length;

  const getAuthorColor = (userId: string): string | undefined => {
    if (isDm) return undefined;
    const roleIds = memberRoleMap[userId];
    if (!roleIds || roleIds.length === 0) return undefined;
    const matching = roles
      .filter((r) => roleIds.includes(r.id))
      .sort((a, b) => a.position - b.position);
    return matching[0]?.color;
  };

  const uploadFile = async (file: File) => {
    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: file.name, mimeType: file.type || 'application/octet-stream', dataUrl }),
      });
      if (res.ok) {
        const att = (await res.json()) as Attachment;
        setPendingAttachments((prev) => [...prev, att].slice(0, 4));
      }
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!canAttachMedia || !canSendMessages) return;
    const items = Array.from(e.clipboardData.items);
    const fileItem = items.find((i) => i.kind === 'file');
    if (fileItem) {
      const f = fileItem.getAsFile();
      if (f) {
        e.preventDefault();
        uploadFile(f);
      }
    }
  };

  const handleDraftChange = (val: string) => {
    setDraft(val);
    const caret = textareaRef.current?.selectionStart ?? val.length;
    const before = val.slice(0, caret);
    const match = /@([a-zA-Z0-9_]*)$/.exec(before);
    if (mentionTimerRef.current) window.clearTimeout(mentionTimerRef.current);
    mentionTimerRef.current = window.setTimeout(() => {
      setMentionQuery(match ? match[1].toLowerCase() : null);
    }, 60);
  };

  const insertMention = (handle: string) => {
    const caret = textareaRef.current?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret).replace(/@([a-zA-Z0-9_]*)$/, `@${handle} `);
    const after = draft.slice(caret);
    setDraft(before + after);
    setMentionQuery(null);
    textareaRef.current?.focus();
  };

  const handleSend = () => {
    if (!draft.trim() && pendingAttachments.length === 0) return;
    onSendMessage(draft, replyTo?.id, pendingAttachments);
    setDraft('');
    setReplyTo(null);
    setPendingAttachments([]);
    setMentionQuery(null);
  };

  const jumpToMessage = (id: string) => {
    setShowPins(false);
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('bg-[#5865f2]/20');
      setTimeout(() => el.classList.remove('bg-[#5865f2]/20'), 1400);
    }
  };

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    const base = [
      ...(canMentionEveryone
        ? [{ id: '__everyone', username: 'everyone', subtitle: 'Notify everyone in channel' }]
        : []),
      ...mentionableUsers.map((u) => ({ id: u.id, username: u.username, subtitle: u.customStatus || u.id })),
    ];
    return base.filter((item) => item.username.toLowerCase().includes(mentionQuery)).slice(0, 6);
  }, [mentionQuery, mentionableUsers, canMentionEveryone]);

  return (
    <main className="flex-1 min-w-0 bg-[#313338] flex flex-col h-full">
      {/* Top Channel Header */}
      <header className="h-12 px-2.5 md:px-4 flex items-center justify-between gap-2 md:gap-4 border-b border-[#1f2023] shrink-0">
        <div className="flex items-center gap-1.5 md:gap-2 min-w-0">
          {onOpenMobileNav && (
            <button
              type="button"
              onClick={onOpenMobileNav}
              aria-label="Open channels and servers"
              className="md:hidden p-1.5 -ml-1 rounded-md text-[#b5bac1] hover:text-white active:bg-[#35373c] shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          {isGroupDm && groupAvatarUrl ? (
            <img
              src={groupAvatarUrl}
              alt={channelName}
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-full object-cover shrink-0 border border-[#1e1f22]"
            />
          ) : isDm ? (
            <span className="text-[#949ba4] font-semibold shrink-0">@</span>
          ) : (
            <Hash className="w-5 h-5 text-[#80848e] shrink-0" />
          )}
          <h1 className="text-[15px] font-semibold text-[#f2f3f5] truncate flex items-center gap-1.5 min-w-0">
            <span className="truncate">{channelName}</span>
            {isHidden && <Lock className="w-3.5 h-3.5 text-[#f0b232]/85 shrink-0" aria-label="Hidden channel" />}
          </h1>
          {channelTopic && (
            <>
              <span className="hidden md:inline-block w-[1px] h-4 bg-[#3f4147] shrink-0" />
              <p className="hidden md:block text-xs text-[#949ba4] truncate">{channelTopic}</p>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 md:gap-2 shrink-0">
          {!connected && (
            <span className="hidden sm:inline text-xs text-[#f0b232] whitespace-nowrap">Reconnecting...</span>
          )}

          {isGroupDm && onOpenAddMembers && (
            <button
              type="button"
              onClick={onOpenAddMembers}
              title="Add members to group"
              className="px-2 md:px-2.5 py-1.5 md:py-1 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">+ Add Members</span>
              <span className="sm:hidden">Add</span>
            </button>
          )}

          {isDm && onStartOrJoinCall && (
            inCall && onLeaveCall ? (
              <button
                type="button"
                onClick={onLeaveCall}
                title="Leave Voice Call"
                className="p-1.5 rounded bg-[#f23f43]/15 text-[#f23f43] hover:bg-[#f23f43] hover:text-white transition-colors"
              >
                <PhoneOff className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartOrJoinCall}
                title={hasActiveCall ? 'Join Voice Call' : 'Start Voice Call'}
                className={`p-1.5 rounded transition-colors flex items-center gap-1.5 ${
                  hasActiveCall
                    ? 'bg-[#23a55a] text-white hover:bg-[#1e8f4d] px-2.5 text-xs font-medium'
                    : 'text-[#b5bac1] hover:text-[#f2f3f5] hover:bg-[#35373c]'
                }`}
              >
                <PhoneCall className="w-4 h-4" />
                {hasActiveCall && <span className="whitespace-nowrap">Join Call</span>}
              </button>
            )
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPins((p) => !p)}
              title="Pinned Messages"
              className={`p-1.5 rounded transition-colors flex items-center gap-1 ${
                showPins ? 'bg-[#404249] text-white' : 'text-[#b5bac1] hover:text-[#f2f3f5] hover:bg-[#35373c]'
              }`}
            >
              <Pin className="w-4 h-4" />
              {pinnedMessages.length > 0 && (
                <span className="text-[11px] font-mono tabular-nums">{pinnedMessages.length}</span>
              )}
            </button>

            {showPins && (
              <div className="absolute right-0 top-10 w-[340px] max-w-[90vw] rounded-lg bg-[#232428] border border-[#1e1f22] shadow-2xl z-30 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#1e1f22] flex items-center justify-between border-b border-[#2b2d31]">
                  <span className="text-sm font-semibold text-[#f2f3f5]">Pinned Messages</span>
                  <button type="button" onClick={() => setShowPins(false)} className="text-[#949ba4] hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto scrollbar-thin p-2 space-y-2">
                  {pinnedMessages.length === 0 ? (
                    <div className="py-6 text-center text-xs text-[#949ba4]">
                      No pinned messages in this channel yet.
                    </div>
                  ) : (
                    pinnedMessages.map((pm) => (
                      <div
                        key={pm.id}
                        className="p-2.5 rounded bg-[#2b2d31] border border-[#1e1f22] space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#f2f3f5]">
                            {users[pm.authorId]?.username || 'Unknown'}
                          </span>
                          <button
                            type="button"
                            onClick={() => jumpToMessage(pm.id)}
                            className="text-[#5865f2] hover:underline text-[11px]"
                          >
                            Jump
                          </button>
                        </div>
                        <p className="text-xs text-[#dbdee1] line-clamp-3 whitespace-pre-wrap">
                          {pm.content}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {isGroupDm && onOpenGroupSettings && (
            <button
              type="button"
              onClick={onOpenGroupSettings}
              title="Group Settings"
              className="p-1.5 rounded text-[#b5bac1] hover:text-[#f2f3f5] hover:bg-[#35373c] transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Active Group / DM Voice Call Panel */}
      {callPanel}

      {/* Server Announcement Banner */}
      {announcement && !isDm && (
        <div className="px-4 py-2 bg-[#2b2d31] border-b border-[#1f2023] text-xs text-[#dbdee1] flex items-center gap-2 shrink-0">
          <Pin className="w-3.5 h-3.5 text-[#f0b232] shrink-0" />
          <span className="truncate">{announcement}</span>
        </div>
      )}

      {/* Scrollable Messages */}
      <div className="flex-1 overflow-y-auto pb-4">
        {/* Channel welcome anchor */}
        <div className="px-4 pt-6 pb-4 border-b border-[#3f4147]/50 mb-2">
          <div className="w-12 h-12 rounded-full bg-[#404249] flex items-center justify-center mb-2.5 text-[#f2f3f5] overflow-hidden">
            {isGroupDm && groupAvatarUrl ? (
              <img
                src={groupAvatarUrl}
                alt={channelName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : isDm ? (
              <span className="text-xl font-bold">@</span>
            ) : (
              <Hash className="w-7 h-7" />
            )}
          </div>
          <h2 className="text-2xl font-bold text-[#f2f3f5]">
            {isDm ? channelName : `Welcome to #${channelName}`}
          </h2>
          <p className="text-sm text-[#949ba4] mt-1">
            {channelTopic || `This is the start of ${isDm ? channelName : `#${channelName}`}.`}
          </p>
        </div>

        {hiddenCount > 0 && (
          <div className="px-4 py-2 text-center">
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + 60)}
              className="px-3 py-1 rounded bg-[#2b2d31] hover:bg-[#383a40] text-xs font-medium text-[#dbdee1] transition-colors"
            >
              Load earlier messages ({hiddenCount} more)
            </button>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-sm font-medium text-[#dbdee1]">No messages yet</p>
            <p className="text-xs text-[#949ba4] mt-1">
              Send the first message below to start the conversation.
            </p>
          </div>
        ) : (
          visibleMessages.map((msg, idx) => {
            const prev = visibleMessages[idx - 1];
            const grouped =
              !!prev &&
              prev.authorId === msg.authorId &&
              !msg.replyToId &&
              new Date(msg.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60_000;
            const replyMsg = msg.replyToId ? msgMap[msg.replyToId] : undefined;

            return (
              <MessageItem
                key={msg.id}
                message={msg}
                author={users[msg.authorId]}
                authorColor={getAuthorColor(msg.authorId)}
                replyToMessage={replyMsg}
                replyToAuthor={replyMsg ? users[replyMsg.authorId] : undefined}
                grouped={grouped}
                currentUserId={currentUserId}
                users={users}
                canEditAny={canEditAnyMessage}
                canDeleteAny={canDeleteAnyMessage}
                canPin={canPinMessages}
                onReply={(m) => {
                  setReplyTo(m);
                  textareaRef.current?.focus();
                }}
                onEdit={onEditMessage}
                onDelete={onDeleteMessage}
                onReact={onReactMessage}
                onTogglePin={onTogglePin}
                onJumpToReply={jumpToMessage}
                onClickAuthor={onClickAuthor}
              />
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="px-2.5 md:px-4 pb-2.5 md:pb-4 pt-1 shrink-0 relative">
        {/* @Mention Autocomplete */}
        {mentionCandidates.length > 0 && (
          <div className="absolute left-4 right-4 bottom-full mb-1 bg-[#232428] border border-[#1e1f22] rounded-lg shadow-xl overflow-hidden z-20">
            {mentionCandidates.map((cand) => (
              <button
                key={cand.id}
                type="button"
                onClick={() => insertMention(cand.username)}
                className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#35373c] transition-colors"
              >
                <span className="text-sm font-medium text-[#f2f3f5]">@{cand.username}</span>
                <span className="text-xs text-[#949ba4] truncate ml-3">{cand.subtitle}</span>
              </button>
            ))}
          </div>
        )}

        {/* Reply Bar */}
        {replyTo && (
          <div className="flex items-center justify-between px-3 py-1.5 bg-[#2b2d31] rounded-t-lg border-b border-[#3f4147] text-xs text-[#949ba4]">
            <span className="truncate">
              Replying to{' '}
              <strong className="text-[#f2f3f5]">
                {users[replyTo.authorId]?.username || 'user'}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="text-[#949ba4] hover:text-white ml-2"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Pending Attachments Preview */}
        {pendingAttachments.length > 0 && (
          <div className={`flex flex-wrap gap-2 p-2.5 bg-[#2b2d31] border-b border-[#3f4147] ${replyTo ? '' : 'rounded-t-lg'}`}>
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="relative flex items-center gap-2 px-2.5 py-1.5 rounded bg-[#1e1f22] text-xs text-[#dbdee1]"
              >
                <span className="truncate max-w-[160px]">{att.name}</span>
                <button
                  type="button"
                  onClick={() => setPendingAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                  className="text-[#949ba4] hover:text-[#f23f43]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {voiceError && (
          <div className="mb-1.5 px-3 py-1.5 rounded bg-[#f23f43]/15 text-[#f23f43] text-xs flex items-center justify-between">
            <span>{voiceError}</span>
            <button type="button" onClick={() => setVoiceError(null)} className="hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {isRecording ? (
          <div
            className={`flex items-center gap-3 bg-[#383a40] px-3 py-2 border border-[#f23f43]/50 ${
              replyTo || pendingAttachments.length > 0 ? 'rounded-b-lg' : 'rounded-lg'
            }`}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-[#f23f43] animate-pulse shrink-0" />
            <span className="text-xs font-mono tabular-nums text-[#f2f3f5] shrink-0">
              {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
            </span>
            <div className="flex-1 flex items-center gap-[3px] h-7 overflow-hidden">
              {recordLevels.map((lvl, idx) => (
                <span
                  key={idx}
                  className="flex-1 rounded-full bg-[#5865f2] transition-all duration-100"
                  style={{ height: `${Math.max(15, Math.round(lvl * 100))}%` }}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={cancelVoiceRecording}
              title="Discard voice message"
              className="p-1.5 rounded text-[#b5bac1] hover:text-[#f23f43] hover:bg-[#404249] transition-colors shrink-0"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={sendVoiceRecording}
              title="Send voice message"
              className="px-3 py-1.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </div>
        ) : (
          <div
            className={`flex items-end gap-2 bg-[#383a40] px-3 py-2 ${
              replyTo || pendingAttachments.length > 0 ? 'rounded-b-lg' : 'rounded-lg'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept="image/*,audio/*,.txt,.md,.rs,.toml,.json,.ts,.tsx"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) uploadFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || !canSendMessages || !canAttachMedia}
              title={
                !canAttachMedia
                  ? 'Your role does not allow media attachments'
                  : 'Attach image, audio, or snippet'
              }
              className="p-1.5 text-[#b5bac1] hover:text-[#f2f3f5] rounded hover:bg-[#404249] transition-colors shrink-0 disabled:opacity-40"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              disabled={!canSendMessages}
              onChange={(e) => handleDraftChange(e.target.value)}
              onPaste={handlePaste}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={
                !canSendMessages
                  ? 'You do not have permission to send messages in this channel.'
                  : `Message ${isDm ? channelName : `#${channelName}`} (supports @mentions and \`\`\`code blocks)`
              }
              className="flex-1 bg-transparent text-base md:text-[14.5px] text-[#f2f3f5] placeholder-[#80848e] outline-none resize-none max-h-36 leading-relaxed py-1 disabled:cursor-not-allowed"
            />

            {canSendMessages && canSendVoiceMessages && (
              <button
                type="button"
                onClick={startVoiceRecording}
                disabled={uploadingVoice}
                title={uploadingVoice ? 'Sending voice message...' : 'Record voice message'}
                className="p-1.5 rounded text-[#b5bac1] hover:text-[#f2f3f5] hover:bg-[#404249] transition-colors shrink-0 disabled:opacity-40"
              >
                <Mic className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleSend}
              disabled={!canSendMessages || (!draft.trim() && pendingAttachments.length === 0)}
              title="Send message"
              className="p-1.5 rounded bg-[#5865f2] hover:bg-[#4752c4] text-white transition-colors shrink-0 disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
