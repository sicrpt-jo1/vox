import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppStateSnapshot, ClientEvent, RtcSignalPayload, ServerEvent } from '../shared/types.ts';

export type RtcSignalListener = (dmId: string, fromUserId: string, signal: RtcSignalPayload) => void;

const SAVED_ACCOUNTS_KEY = 'voxcord_saved_accounts_v1';
const ACTIVE_ACCOUNT_KEY = 'voxcord_active_account_v1';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function useChatSocket() {
  const [snapshot, setSnapshot] = useState<AppStateSnapshot | null>(null);
  const [activeUserId, setActiveUserId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_ACCOUNT_KEY) || '';
    } catch {
      return '';
    }
  });
  const [savedAccountIds, setSavedAccountIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_ACCOUNTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [connected, setConnected] = useState(false);
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [unreadByChannel, setUnreadByChannel] = useState<Record<string, number>>({});

  const wsRef = useRef<WebSocket | null>(null);
  const queueRef = useRef<ClientEvent[]>([]);
  const activeChannelRef = useRef<string | null>(null);
  const activeUserRef = useRef<string>(activeUserId);
  const rtcListenerRef = useRef<RtcSignalListener | null>(null);
  const errorTimerRef = useRef<number | null>(null);

  const registerRtcListener = useCallback((fn: RtcSignalListener | null) => {
    rtcListenerRef.current = fn;
  }, []);

  useEffect(() => {
    activeUserRef.current = activeUserId;
    try {
      localStorage.setItem(ACTIVE_ACCOUNT_KEY, activeUserId);
    } catch {
      // ignore
    }
  }, [activeUserId]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(savedAccountIds));
    } catch {
      // ignore
    }
  }, [savedAccountIds]);

  const setActiveChannelForUnread = useCallback((channelId: string | null) => {
    activeChannelRef.current = channelId;
    if (channelId) {
      setUnreadByChannel((prev) => {
        if (!prev[channelId]) return prev;
        const next = { ...prev };
        delete next[channelId];
        return next;
      });
    }
  }, []);

  const showError = useCallback((msg: string) => {
    setErrorToast(msg);
    if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current);
    errorTimerRef.current = window.setTimeout(() => {
      errorTimerRef.current = null;
      setErrorToast((curr) => (curr === msg ? null : curr));
    }, 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current) window.clearTimeout(errorTimerRef.current);
    };
  }, []);

  const sendEvent = useCallback((event: ClientEvent) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(textEncoder.encode(JSON.stringify(event)));
    } else {
      queueRef.current.push(event);
    }

    // Optimistic UI updates for zero-latency send, edit, and delete
    if (event.type === 'message:send') {
      setSnapshot((prev) => {
        if (!prev) return prev;
        const list = prev.messages[event.channelId] || [];
        if (list.some((m) => m.id === event.id)) return prev;
        return {
          ...prev,
          messages: {
            ...prev.messages,
            [event.channelId]: [
              ...list,
              {
                id: event.id,
                channelId: event.channelId,
                authorId: event.authorId,
                content: event.content.trimEnd(),
                replyToId: event.replyToId,
                attachments: event.attachments || [],
                reactions: [],
                pinned: false,
                edited: false,
                createdAt: new Date().toISOString(),
              },
            ],
          },
        };
      });
    } else if (event.type === 'message:edit') {
      setSnapshot((prev) => {
        if (!prev) return prev;
        const list = prev.messages[event.channelId];
        if (!list) return prev;
        return {
          ...prev,
          messages: {
            ...prev.messages,
            [event.channelId]: list.map((m) =>
              m.id === event.messageId
                ? { ...m, content: event.content.trimEnd(), edited: true, updatedAt: new Date().toISOString() }
                : m
            ),
          },
        };
      });
    } else if (event.type === 'message:delete') {
      setSnapshot((prev) => {
        if (!prev) return prev;
        const list = prev.messages[event.channelId];
        if (!list) return prev;
        return {
          ...prev,
          messages: {
            ...prev.messages,
            [event.channelId]: list.filter((m) => m.id !== event.messageId),
          },
        };
      });
    } else if (event.type === 'dm:update') {
      setSnapshot((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          dms: prev.dms.map((d) => {
            if (d.id !== event.dmId) return d;
            return {
              ...d,
              ...(event.patch.name !== undefined && event.patch.name.trim()
                ? { name: event.patch.name.trim().slice(0, 40) }
                : {}),
              ...(event.patch.avatarUrl !== undefined
                ? { avatarUrl: event.patch.avatarUrl.trim() || undefined }
                : {}),
            };
          }),
        };
      });
    }
  }, []);

  useEffect(() => {
    let closedByEffect = false;
    let reconnectTimer: number | undefined;
    let attempt = 0;

    function connect() {
      if (closedByEffect) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
        ws.send(
          textEncoder.encode(
            JSON.stringify({ type: 'auth:identify', userId: activeUserRef.current } satisfies ClientEvent)
          )
        );
        while (queueRef.current.length > 0) {
          const ev = queueRef.current.shift()!;
          ws.send(textEncoder.encode(JSON.stringify(ev)));
        }
      };

      ws.onmessage = (ev) => {
        let parsed: ServerEvent;
        try {
          const raw =
            ev.data instanceof ArrayBuffer
              ? textDecoder.decode(ev.data)
              : String(ev.data);
          parsed = JSON.parse(raw) as ServerEvent;
        } catch {
          return;
        }

        switch (parsed.type) {
          case 'state:init': {
            setSnapshot(parsed.state);
            setActiveUserId(parsed.youId);
            if (parsed.youId) {
              setSavedAccountIds((prev) =>
                prev.includes(parsed.youId) ? prev : [...prev, parsed.youId]
              );
            } else {
              // Purge stale local account IDs if server store was cleared
              setSavedAccountIds((prev) => prev.filter((id) => !!parsed.state.users[id]));
            }
            break;
          }
          case 'presence:update': {
            setSnapshot((prev) =>
              prev ? { ...prev, onlineUserIds: parsed.onlineUserIds } : prev
            );
            break;
          }
          case 'user:upserted': {
            setSnapshot((prev) =>
              prev
                ? {
                    ...prev,
                    users: { ...prev.users, [parsed.user.id]: parsed.user },
                  }
                : prev
            );
            break;
          }
          case 'server:upserted': {
            let removedChannelIds: string[] = [];
            setSnapshot((prev) => {
              if (!prev) return prev;
              const prevServer = prev.servers.find((s) => s.id === parsed.server.id);
              const nextChannelIds = new Set(parsed.server.channels.map((c) => c.id));
              let nextMessages = prev.messages;
              if (prevServer) {
                removedChannelIds = prevServer.channels
                  .filter((c) => !nextChannelIds.has(c.id))
                  .map((c) => c.id);
                if (removedChannelIds.length > 0) {
                  nextMessages = { ...prev.messages };
                  for (const rid of removedChannelIds) {
                    delete nextMessages[rid];
                  }
                }
              }
              return {
                ...prev,
                servers: prevServer
                  ? prev.servers.map((s) => (s.id === parsed.server.id ? parsed.server : s))
                  : [...prev.servers, parsed.server],
                messages: nextMessages,
              };
            });
            if (removedChannelIds.length > 0) {
              setUnreadByChannel((prev) => {
                let changed = false;
                const next = { ...prev };
                for (const rid of removedChannelIds) {
                  if (rid in next) {
                    delete next[rid];
                    changed = true;
                  }
                }
                return changed ? next : prev;
              });
            }
            break;
          }
          case 'server:deleted': {
            setSnapshot((prev) => {
              if (!prev) return prev;
              const target = prev.servers.find((s) => s.id === parsed.serverId);
              const nextMessages = { ...prev.messages };
              if (target) {
                for (const ch of target.channels) {
                  delete nextMessages[ch.id];
                }
              }
              return {
                ...prev,
                servers: prev.servers.filter((s) => s.id !== parsed.serverId),
                messages: nextMessages,
              };
            });
            break;
          }
          case 'server:error': {
            showError(parsed.message);
            break;
          }
          case 'dm:upserted': {
            setSnapshot((prev) => {
              if (!prev) return prev;
              const exists = prev.dms.some((d) => d.id === parsed.dm.id);
              return {
                ...prev,
                dms: exists
                  ? prev.dms.map((d) => (d.id === parsed.dm.id ? parsed.dm : d))
                  : [parsed.dm, ...prev.dms],
                messages: prev.messages[parsed.dm.id]
                  ? prev.messages
                  : { ...prev.messages, [parsed.dm.id]: [] },
              };
            });
            break;
          }
          case 'dm:deleted': {
            setSnapshot((prev) => {
              if (!prev) return prev;
              const nextMessages = { ...prev.messages };
              delete nextMessages[parsed.dmId];
              return {
                ...prev,
                dms: prev.dms.filter((d) => d.id !== parsed.dmId),
                messages: nextMessages,
              };
            });
            break;
          }
          case 'message:created': {
            const msg = parsed.message;
            setSnapshot((prev) => {
              if (!prev) return prev;
              const list = prev.messages[msg.channelId] || [];
              // Idempotency guard (also reconciles optimistic send)
              if (list.some((m) => m.id === msg.id)) {
                return {
                  ...prev,
                  messages: {
                    ...prev.messages,
                    [msg.channelId]: list.map((m) => (m.id === msg.id ? msg : m)),
                  },
                };
              }
              return {
                ...prev,
                messages: {
                  ...prev.messages,
                  [msg.channelId]: [...list, msg],
                },
              };
            });

            if (msg.channelId !== activeChannelRef.current && msg.authorId !== activeUserRef.current) {
              setUnreadByChannel((prev) => ({
                ...prev,
                [msg.channelId]: (prev[msg.channelId] || 0) + 1,
              }));
            }
            break;
          }
          case 'message:updated': {
            const msg = parsed.message;
            setSnapshot((prev) => {
              if (!prev) return prev;
              const list = prev.messages[msg.channelId] || [];
              return {
                ...prev,
                messages: {
                  ...prev.messages,
                  [msg.channelId]: list.map((m) => (m.id === msg.id ? msg : m)),
                },
              };
            });
            break;
          }
          case 'message:deleted': {
            setSnapshot((prev) => {
              if (!prev) return prev;
              const list = prev.messages[parsed.channelId] || [];
              return {
                ...prev,
                messages: {
                  ...prev.messages,
                  [parsed.channelId]: list.filter((m) => m.id !== parsed.messageId),
                },
              };
            });
            break;
          }
          case 'voice:updated': {
            setSnapshot((prev) =>
              prev ? { ...prev, voiceStates: parsed.voiceStates } : prev
            );
            break;
          }
          case 'calls:updated': {
            setSnapshot((prev) =>
              prev ? { ...prev, activeCalls: parsed.activeCalls } : prev
            );
            break;
          }
          case 'streams:updated': {
            setSnapshot((prev) =>
              prev ? { ...prev, activeStreams: parsed.activeStreams } : prev
            );
            break;
          }
          case 'rtc:signal': {
            rtcListenerRef.current?.(parsed.dmId, parsed.fromUserId, parsed.signal);
            break;
          }
          case 'friends:updated': {
            setSnapshot((prev) =>
              prev
                ? {
                    ...prev,
                    friends: {
                      ...prev.friends,
                      [parsed.userId]: parsed.friendIds,
                    },
                  }
                : prev
            );
            break;
          }
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!closedByEffect) {
          const delay = Math.min(1000 * Math.pow(1.5, attempt++), 6000);
          reconnectTimer = window.setTimeout(connect, delay);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      closedByEffect = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [showError]);

  const switchAccount = useCallback(
    (userId: string) => {
      setActiveUserId(userId);
      setSavedAccountIds((prev) => (prev.includes(userId) ? prev : [...prev, userId]));
      sendEvent({ type: 'auth:identify', userId });
    },
    [sendEvent]
  );

  const createAccount = useCallback(
    (username: string, avatarColor?: string) => {
      sendEvent({ type: 'profile:create', username, avatarColor });
    },
    [sendEvent]
  );

  const signOut = useCallback(() => {
    setActiveUserId('');
    sendEvent({ type: 'auth:identify', userId: '' });
  }, [sendEvent]);

  return {
    snapshot,
    activeUserId,
    savedAccountIds,
    connected,
    errorToast,
    clearError: () => setErrorToast(null),
    unreadByChannel,
    setActiveChannelForUnread,
    sendEvent,
    switchAccount,
    createAccount,
    signOut,
    registerRtcListener,
  };
}
