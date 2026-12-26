import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Check,
  Copy,
  FileText,
  Mic,
  MoreVertical,
  Pause,
  Pencil,
  Pin,
  PinOff,
  Play,
  Reply,
  SmilePlus,
  Trash2,
  X,
} from 'lucide-react';
import type { Message, UserProfile } from '../shared/types.ts';
import { Avatar } from './Avatar.tsx';

const QUICK_EMOJIS = ['👍', '🔥', '🦀', '✅', '🚀', '⚡', '😄', '👀'];

interface MessageItemProps {
  message: Message;
  author?: UserProfile;
  authorColor?: string;
  replyToMessage?: Message;
  replyToAuthor?: UserProfile;
  grouped: boolean;
  currentUserId: string;
  users: Record<string, UserProfile>;
  canEditAny?: boolean;
  canDeleteAny?: boolean;
  canPin?: boolean;
  onReply: (msg: Message) => void;
  onEdit: (msgId: string, content: string) => void;
  onDelete: (msgId: string) => void;
  onReact: (msgId: string, emoji: string) => void;
  onTogglePin: (msgId: string, pinned: boolean) => void;
  onJumpToReply?: (msgId: string) => void;
  onClickAuthor?: (userId: string) => void;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="my-1.5 rounded-md bg-[#232428] border border-[#1e1f22] overflow-hidden max-w-2xl">
      <div className="flex items-center justify-between px-3 py-1 bg-[#1e1f22] text-[11px] font-mono text-[#949ba4]">
        <span>{language || 'text'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-[#f2f3f5] transition-colors"
        >
          {copied ? <Check className="w-3 h-3 text-[#23a55a]" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12.5px] leading-relaxed font-mono text-[#dbdee1]">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInlineFormatting(text: string, currentUsername?: string): ReactNode[] {
  // Tokenize inline code, bold, italic, @mentions, and URLs safely (no dangerouslySetInnerHTML)
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|@[a-zA-Z0-9_]+|https?:\/\/[^\s)]+)/g;
  const parts = text.split(pattern);

  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-[#232428] text-[#e6e8ec] font-mono text-[12.5px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#f2f3f5]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic text-[#e6e8ec]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('@')) {
      const isEveryone = part.toLowerCase() === '@everyone';
      const isSelf = currentUsername && part.toLowerCase() === `@${currentUsername.toLowerCase()}`;
      return (
        <span
          key={idx}
          className={`px-1 rounded font-medium ${
            isEveryone || isSelf
              ? 'bg-[#f0b232]/20 text-[#f9d976]'
              : 'bg-[#5865f2]/25 text-[#c9cdfb] hover:bg-[#5865f2]/40'
          }`}
        >
          {part}
        </span>
      );
    }
    if (part.startsWith('http://') || part.startsWith('https://')) {
      return (
        <a
          key={idx}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#00a8fc] hover:underline break-all"
        >
          {part}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderMessageContent(content: string, currentUsername?: string): ReactNode {
  const blocks: ReactNode[] = [];
  const fenceRegex = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const textChunk = content.slice(lastIndex, match.index);
      blocks.push(
        <span key={`t-${lastIndex}`} className="whitespace-pre-wrap break-words">
          {renderInlineFormatting(textChunk, currentUsername)}
        </span>
      );
    }
    blocks.push(
      <CodeBlock
        key={`c-${match.index}`}
        language={match[1]}
        code={match[2].replace(/\n$/, '')}
      />
    );
    lastIndex = fenceRegex.lastIndex;
  }

  if (lastIndex < content.length) {
    blocks.push(
      <span key={`t-${lastIndex}`} className="whitespace-pre-wrap break-words">
        {renderInlineFormatting(content.slice(lastIndex), currentUsername)}
      </span>
    );
  }

  return blocks;
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatAudioDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function VoiceMessagePlayer({ url, name, size }: { url: string; name: string; size: number }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.src = url;
    audioRef.current = audio;

    const onLoadedMeta = () => {
      if (Number.isFinite(audio.duration)) setDuration(audio.duration);
    };
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);
    const onError = () => {
      setLoadError(true);
      setPlaying(false);
    };

    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('durationchange', onLoadedMeta);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('durationchange', onLoadedMeta);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('error', onError);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    };
  }, [url]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || loadError) return;
    if (audio.paused) {
      audio.play().catch(() => setLoadError(true));
    } else {
      audio.pause();
    }
  };

  const handleSeek = (val: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(duration) || duration <= 0) return;
    audio.currentTime = val;
    setCurrentTime(val);
  };

  return (
    <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-[#2b2d31] border border-[#1e1f22] w-full max-w-xs">
      <button
        type="button"
        onClick={togglePlay}
        disabled={loadError}
        title={playing ? 'Pause voice message' : 'Play voice message'}
        className="w-9 h-9 rounded-full bg-[#5865f2] hover:bg-[#4752c4] disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition-colors"
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
      </button>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#dbdee1] truncate">
            <Mic className="w-3 h-3 text-[#5865f2] shrink-0" />
            {loadError ? 'Audio unavailable' : name.startsWith('voice-note-') ? 'Voice Message' : name}
          </span>
          <span className="text-[10px] font-mono tabular-nums text-[#949ba4] shrink-0">
            {formatAudioDuration(currentTime)} / {formatAudioDuration(duration)}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.05}
          value={duration > 0 ? Math.min(currentTime, duration) : 0}
          onChange={(e) => handleSeek(Number(e.target.value))}
          disabled={loadError || duration <= 0}
          aria-label="Seek voice message"
          className="w-full h-1 accent-[#5865f2] cursor-pointer disabled:cursor-default"
        />
        <div className="text-[10px] font-mono tabular-nums text-[#6d737b]">
          {(size / 1024).toFixed(1)} KB
        </div>
      </div>
    </div>
  );
}

export const MessageItem = memo(function MessageItem({
  message,
  author,
  authorColor,
  replyToMessage,
  replyToAuthor,
  grouped,
  currentUserId,
  users,
  canEditAny = false,
  canDeleteAny = false,
  canPin = true,
  onReply,
  onEdit,
  onDelete,
  onReact,
  onTogglePin,
  onJumpToReply,
  onClickAuthor,
}: MessageItemProps) {
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(message.content);
  const [showPicker, setShowPicker] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const longPressTimerRef = useRef<number | null>(null);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const isOwn = message.authorId === currentUserId;
  const canEdit = isOwn || canEditAny;
  const canDelete = isOwn || canDeleteAny;

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartPosRef.current = null;
  };

  useEffect(() => {
    return () => clearLongPress();
  }, []);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
    };
  }, [ctxMenu]);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileSheetOpen]);

  const currentUser = users[currentUserId];
  const mentionsMe =
    message.content.toLowerCase().includes('@everyone') ||
    (currentUser && message.content.toLowerCase().includes(`@${currentUser.username.toLowerCase()}`));

  const handleSaveEdit = () => {
    if (editDraft.trim() && editDraft.trim() !== message.content) {
      onEdit(message.id, editDraft.trim());
    }
    setEditing(false);
  };

  return (
    <div
      id={`msg-${message.id}`}
      onContextMenu={(e) => {
        e.preventDefault();
        setShowPicker(false);
        const x = Math.min(e.clientX, window.innerWidth - 190);
        const y = Math.min(e.clientY, window.innerHeight - 230);
        setCtxMenu({ x, y });
      }}
      onTouchStart={(e) => {
        if (editing || e.touches.length !== 1) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, a, input, textarea, select')) return;
        const touch = e.touches[0];
        touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
        clearLongPress();
        touchStartPosRef.current = { x: touch.clientX, y: touch.clientY };
        longPressTimerRef.current = window.setTimeout(() => {
          setShowPicker(false);
          setCtxMenu(null);
          setMobileSheetOpen(true);
          clearLongPress();
        }, 450);
      }}
      onTouchMove={(e) => {
        if (!touchStartPosRef.current || e.touches.length !== 1) {
          clearLongPress();
          return;
        }
        const touch = e.touches[0];
        const dx = Math.abs(touch.clientX - touchStartPosRef.current.x);
        const dy = Math.abs(touch.clientY - touchStartPosRef.current.y);
        if (dx > 10 || dy > 10) {
          clearLongPress();
        }
      }}
      onTouchEnd={clearLongPress}
      onTouchCancel={clearLongPress}
      className={`group relative px-3 md:px-4 transition-colors select-text ${
        grouped ? 'py-0.5' : 'pt-3 pb-0.5 mt-1'
      } ${
        mentionsMe
          ? 'bg-[#f0b232]/[0.07] hover:bg-[#f0b232]/[0.11]'
          : 'hover:bg-[#2e3035] active:bg-[#2e3035]/80'
      }`}
    >
      {/* Reply preview line */}
      {message.replyToId && (
        <div className="flex items-center gap-2 ml-12 mb-1 text-xs text-[#949ba4]">
          <Reply className="w-3.5 h-3.5 rotate-180 shrink-0 text-[#80848e]" />
          {replyToMessage ? (
            <button
              type="button"
              onClick={() => onJumpToReply?.(replyToMessage.id)}
              className="flex items-center gap-1.5 min-w-0 hover:text-[#f2f3f5] transition-colors"
            >
              <span className="font-semibold text-[#dbdee1] shrink-0">
                @{replyToAuthor?.username || 'user'}
              </span>
              <span className="truncate max-w-md">{replyToMessage.content.replace(/```[\s\S]*?```/g, '[code block]')}</span>
            </button>
          ) : (
            <span className="italic text-[#6d737b]">Original message was deleted</span>
          )}
        </div>
      )}

      <div className="flex items-start gap-4">
        {/* Avatar or hover timestamp */}
        <div className="w-10 shrink-0 flex justify-center">
          {grouped && !message.replyToId ? (
            <span className="text-[10px] font-mono tabular-nums text-[#6d737b] opacity-0 group-hover:opacity-100 mt-1 select-none">
              {formatTime(message.createdAt)}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => author && onClickAuthor?.(author.id)}
              className="mt-0.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5865f2]"
            >
              <Avatar user={author} size="lg" />
            </button>
          )}
        </div>

        {/* Message Body */}
        <div className="min-w-0 flex-1">
          {(!grouped || message.replyToId) && (
            <div className="flex items-baseline gap-2 mb-0.5">
              <button
                type="button"
                onClick={() => author && onClickAuthor?.(author.id)}
                className="text-[15px] font-semibold hover:underline focus-visible:outline-none"
                style={{ color: authorColor || '#f2f3f5' }}
              >
                {author?.username || 'Unknown User'}
              </button>
              <span className="text-[11px] font-mono tabular-nums text-[#949ba4]">
                {formatTime(message.createdAt)}
              </span>
              {message.pinned && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[#f0b232]">
                  <Pin className="w-3 h-3" />
                  Pinned
                </span>
              )}
            </div>
          )}

          {editing ? (
            <div className="space-y-1.5 my-1">
              <textarea
                rows={2}
                value={editDraft}
                onChange={(e) => setEditDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSaveEdit();
                  }
                  if (e.key === 'Escape') {
                    setEditDraft(message.content);
                    setEditing(false);
                  }
                }}
                className="w-full px-3 py-2 rounded bg-[#383a40] text-base md:text-sm text-[#f2f3f5] outline-none focus:ring-1 focus:ring-[#5865f2] resize-none"
                autoFocus
              />
              <div className="flex items-center gap-2 text-[11px] text-[#949ba4]">
                <span>Enter to save · Esc to cancel</span>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="text-[#5865f2] hover:underline font-medium"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditDraft(message.content);
                    setEditing(false);
                  }}
                  className="text-[#949ba4] hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="text-[14.5px] leading-[1.45] text-[#dbdee1]">
              {renderMessageContent(message.content, currentUser?.username)}
              {message.edited && (
                <span className="ml-1.5 text-[10px] text-[#949ba4]">(edited)</span>
              )}
            </div>
          )}

          {/* Attachments */}
          {message.attachments.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {message.attachments.map((att) =>
                att.mimeType.startsWith('image/') ? (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-md overflow-hidden border border-[#1e1f22] max-w-sm bg-[#232428]"
                  >
                    <img
                      src={att.url}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="max-h-72 object-contain"
                    />
                  </a>
                ) : att.mimeType.startsWith('audio/') ? (
                  <VoiceMessagePlayer
                    key={att.id}
                    url={att.url}
                    name={att.name}
                    size={att.size}
                  />
                ) : (
                  <a
                    key={att.id}
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 px-3 py-2 rounded-md bg-[#2b2d31] border border-[#1e1f22] hover:bg-[#35373c] transition-colors"
                  >
                    <FileText className="w-5 h-5 text-[#5865f2] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm text-[#00a8fc] truncate max-w-[220px]">{att.name}</div>
                      <div className="text-[11px] font-mono tabular-nums text-[#949ba4]">
                        {(att.size / 1024).toFixed(1)} KB
                      </div>
                    </div>
                  </a>
                )
              )}
            </div>
          )}

          {/* Reactions */}
          {message.reactions.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {message.reactions.map((rx) => {
                const active = rx.userIds.includes(currentUserId);
                return (
                  <button
                    key={rx.emoji}
                    type="button"
                    onClick={() => onReact(message.id, rx.emoji)}
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs transition-colors border ${
                      active
                        ? 'bg-[#5865f2]/20 border-[#5865f2] text-white'
                        : 'bg-[#2b2d31] border-transparent hover:border-[#4e5058] text-[#dbdee1]'
                    }`}
                  >
                    <span>{rx.emoji}</span>
                    <span className="font-mono tabular-nums text-[11px]">{rx.userIds.length}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Tap Action Trigger */}
      <button
        type="button"
        onClick={() => setMobileSheetOpen(true)}
        aria-label="Message actions"
        className="md:hidden absolute top-1.5 right-2 p-1.5 rounded-md text-[#949ba4] active:bg-[#35373c] active:text-[#f2f3f5]"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {/* Desktop Hover Action Toolbar */}
      <div className="hidden md:flex opacity-0 group-hover:opacity-100 focus-within:opacity-100 absolute -top-3 right-4 items-center bg-[#2b2d31] border border-[#1e1f22] rounded shadow-md transition-opacity z-10">
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowPicker((p) => !p)}
            title="Add reaction"
            className="p-1.5 text-[#b5bac1] hover:text-[#f2f3f5] hover:bg-[#35373c] rounded-l"
          >
            <SmilePlus className="w-4 h-4" />
          </button>
          {showPicker && (
            <div className="absolute right-0 top-9 bg-[#1e1f22] border border-[#3f4147] rounded-md p-1.5 flex items-center gap-1 shadow-xl z-20">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(message.id, emoji);
                    setShowPicker(false);
                  }}
                  className="w-7 h-7 rounded hover:bg-[#35373c] flex items-center justify-center text-sm"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onReply(message)}
          title="Reply"
          className={`p-1.5 text-[#b5bac1] hover:text-[#f2f3f5] hover:bg-[#35373c] ${
            !canPin && !canEdit && !canDelete ? 'rounded-r' : ''
          }`}
        >
          <Reply className="w-4 h-4" />
        </button>

        {canPin && (
          <button
            type="button"
            onClick={() => onTogglePin(message.id, !message.pinned)}
            title={message.pinned ? 'Unpin message' : 'Pin message'}
            className={`p-1.5 text-[#b5bac1] hover:text-[#f2f3f5] hover:bg-[#35373c] ${
              !canEdit && !canDelete ? 'rounded-r' : ''
            }`}
          >
            {message.pinned ? <PinOff className="w-4 h-4 text-[#f0b232]" /> : <Pin className="w-4 h-4" />}
          </button>
        )}

        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setEditDraft(message.content);
              setEditing(true);
            }}
            title={isOwn ? 'Edit message' : 'Edit message (mod)'}
            className={`p-1.5 text-[#b5bac1] hover:text-[#f2f3f5] hover:bg-[#35373c] ${
              !canDelete ? 'rounded-r' : ''
            }`}
          >
            <Pencil className="w-4 h-4" />
          </button>
        )}

        {canDelete && (
          <button
            type="button"
            onClick={() => onDelete(message.id)}
            title={isOwn ? 'Delete message' : 'Delete message (mod)'}
            className="p-1.5 text-[#b5bac1] hover:text-[#f23f43] hover:bg-[#35373c] rounded-r"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Right-click context menu */}
      {ctxMenu && (
        <div
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 rounded-md bg-[#111214] border border-[#2b2d31] shadow-2xl p-1.5 space-y-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => {
              onReply(message);
              setCtxMenu(null);
            }}
            className="w-full px-2.5 py-1.5 rounded flex items-center gap-2 text-[#dbdee1] hover:bg-[#5865f2] hover:text-white text-left"
          >
            <Reply className="w-3.5 h-3.5" />
            Reply
          </button>

          {message.content && (
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(message.content).catch(() => {});
                setCtxMenu(null);
              }}
              className="w-full px-2.5 py-1.5 rounded flex items-center gap-2 text-[#dbdee1] hover:bg-[#5865f2] hover:text-white text-left"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Text
            </button>
          )}

          {canPin && (
            <button
              type="button"
              onClick={() => {
                onTogglePin(message.id, !message.pinned);
                setCtxMenu(null);
              }}
              className="w-full px-2.5 py-1.5 rounded flex items-center gap-2 text-[#dbdee1] hover:bg-[#5865f2] hover:text-white text-left"
            >
              {message.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
              {message.pinned ? 'Unpin Message' : 'Pin Message'}
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setEditDraft(message.content);
                setEditing(true);
                setCtxMenu(null);
              }}
              className="w-full px-2.5 py-1.5 rounded flex items-center gap-2 text-[#dbdee1] hover:bg-[#5865f2] hover:text-white text-left"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Message
            </button>
          )}

          {canDelete && (
            <>
              <div className="my-1 border-t border-[#2b2d31]" />
              <button
                type="button"
                onClick={() => {
                  onDelete(message.id);
                  setCtxMenu(null);
                }}
                className="w-full px-2.5 py-1.5 rounded flex items-center gap-2 text-[#f23f43] hover:bg-[#f23f43] hover:text-white text-left"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Message
              </button>
            </>
          )}
        </div>
      )}

      {/* Mobile Touch-Friendly Bottom Action Sheet */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden flex items-end bg-black/60"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-2xl bg-[#1e1f22] border-t border-[#2b2d31] p-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2 pb-1">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#f2f3f5] truncate">
                  {author?.username || 'Message Actions'}
                </div>
                {message.content && (
                  <div className="text-[11px] text-[#949ba4] truncate">
                    {message.content.replace(/```[\s\S]*?```/g, '[code block]')}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close actions"
                className="p-1.5 rounded-lg text-[#949ba4] hover:text-white bg-[#2b2d31] shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Reactions Row */}
            <div className="flex items-center justify-between gap-1 overflow-x-auto py-1">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(message.id, emoji);
                    setMobileSheetOpen(false);
                  }}
                  className="w-10 h-10 rounded-xl bg-[#2b2d31] active:bg-[#404249] flex items-center justify-center text-lg shrink-0"
                >
                  {emoji}
                </button>
              ))}
            </div>

            <div className="rounded-xl bg-[#2b2d31] overflow-hidden divide-y divide-[#1e1f22] text-sm">
              <button
                type="button"
                onClick={() => {
                  onReply(message);
                  setMobileSheetOpen(false);
                }}
                className="w-full px-4 py-3 flex items-center gap-3 text-[#f2f3f5] active:bg-[#35373c] text-left"
              >
                <Reply className="w-4 h-4 text-[#949ba4]" />
                Reply
              </button>

              {message.content && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(message.content).catch(() => {});
                    setMobileSheetOpen(false);
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3 text-[#f2f3f5] active:bg-[#35373c] text-left"
                >
                  <Copy className="w-4 h-4 text-[#949ba4]" />
                  Copy Text
                </button>
              )}

              {canPin && (
                <button
                  type="button"
                  onClick={() => {
                    onTogglePin(message.id, !message.pinned);
                    setMobileSheetOpen(false);
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3 text-[#f2f3f5] active:bg-[#35373c] text-left"
                >
                  {message.pinned ? (
                    <PinOff className="w-4 h-4 text-[#f0b232]" />
                  ) : (
                    <Pin className="w-4 h-4 text-[#949ba4]" />
                  )}
                  {message.pinned ? 'Unpin Message' : 'Pin Message'}
                </button>
              )}

              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    setEditDraft(message.content);
                    setEditing(true);
                    setMobileSheetOpen(false);
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3 text-[#f2f3f5] active:bg-[#35373c] text-left"
                >
                  <Pencil className="w-4 h-4 text-[#949ba4]" />
                  {isOwn ? 'Edit Message' : 'Edit Message (mod)'}
                </button>
              )}

              {canDelete && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(message.id);
                    setMobileSheetOpen(false);
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3 text-[#f23f43] active:bg-[#f23f43]/15 text-left font-medium"
                >
                  <Trash2 className="w-4 h-4" />
                  {isOwn ? 'Delete Message' : 'Delete Message (mod)'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
