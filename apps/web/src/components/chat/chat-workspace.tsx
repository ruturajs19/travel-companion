'use client';

import {
  listConversationsAction,
  listMessagesAction,
  markReadAction,
  openDirectChatAction,
  searchChatUsersAction,
  sendMessageAction,
} from '@/app/(app)/messages/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  CHAT_EVENTS,
  type ChatUser,
  type ConversationSummary,
  type Message,
  type PresenceUpdatePayload,
  type ReadReceiptPayload,
  type SocketAck,
  type TypingEventPayload,
} from '@travel-companion/contracts';
import {
  ArrowLeft,
  Bell,
  BellRing,
  CheckCheck,
  Loader2,
  Map as MapIcon,
  MessageSquarePlus,
  Search,
  Send,
  Users,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { io, type Socket } from 'socket.io-client';

function formatTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function getDisplayTitle(
  conv: ConversationSummary,
  currentUserId: string,
): string {
  if (conv.type === 'TRIP') {
    return conv.title ?? conv.tripDestination ?? 'Trip Chat';
  }
  const other = conv.participants.find((p) => p.userId !== currentUserId);
  return other?.name?.trim() || other?.email || 'Direct Message';
}

function getAvatarLabel(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function notifyUnreadChanged(conversations: ConversationSummary[]): void {
  const total = conversations.reduce((sum, c) => sum + c.unreadCount, 0);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('tc_chat_unread_changed', { detail: { total } }),
    );
  }
}

function getNotificationPermissionSnapshot(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

function getNotificationPermissionServerSnapshot(): 'unsupported' {
  return 'unsupported';
}

function subscribeNotificationPermission(callback: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('tc_notif_perm_changed', callback);
  return () => window.removeEventListener('tc_notif_perm_changed', callback);
}

export function ChatWorkspace({
  currentUserId,
  initialConversations,
  initialConversationId,
}: {
  currentUserId: string;
  initialConversations: ConversationSummary[];
  initialConversationId: string | null;
}): React.ReactElement {
  const [conversations, setConversations] =
    useState<ConversationSummary[]>(initialConversations);
  const [activeId, setActiveId] = useState<string | null>(
    initialConversationId ?? initialConversations[0]?.id ?? null,
  );
  const [mobileShowThread, setMobileShowThread] = useState(
    Boolean(initialConversationId),
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [typingByConv, setTypingByConv] = useState<
    Record<string, Record<string, string>>
  >({});

  // New DM modal state
  const [newDmOpen, setNewDmOpen] = useState(false);
  const notifPermission = useSyncExternalStore(
    subscribeNotificationPermission,
    getNotificationPermissionSnapshot,
    getNotificationPermissionServerSnapshot,
  );

  async function requestDesktopAlerts() {
    if (typeof Notification === 'undefined') return;
    try {
      await Notification.requestPermission();
      window.dispatchEvent(new Event('tc_notif_perm_changed'));
    } catch {
      // ignore
    }
  }
  const [userQuery, setUserQuery] = useState('');
  const [userResults, setUserResults] = useState<ChatUser[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const activeIdRef = useRef<string | null>(activeId);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeIdRef.current = activeId;
    if (typeof window !== 'undefined') {
      window.__tcActiveChatId = activeId;
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.__tcActiveChatId = null;
      }
    };
  }, [activeId]);

  useEffect(() => {
    notifyUnreadChanged(conversations);
  }, [conversations]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const refreshConversations = useCallback(async () => {
    try {
      const next = await listConversationsAction();
      setConversations(next);
    } catch {
      // ignore transient error
    }
  }, []);

  const markConversationRead = useCallback(
    async (convId: string, upToCreatedAt?: string) => {
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c)),
      );
      const socket = socketRef.current;
      if (socket?.connected) {
        socket.emit(CHAT_EVENTS.MARK_READ, {
          conversationId: convId,
          upToCreatedAt,
        });
      } else {
        await markReadAction(convId, upToCreatedAt).catch(() => undefined);
      }
    },
    [],
  );

  // Connect Socket.IO once on mount
  useEffect(() => {
    let cancelled = false;
    let socket: Socket | null = null;

    (async () => {
      try {
        const res = await fetch('/api/chat-token', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const { accessToken, socketUrl } = (await res.json()) as {
          accessToken: string;
          socketUrl: string;
        };
        if (cancelled) return;

        socket = io(`${socketUrl}/chat`, {
          auth: (cb) => {
            // Fetch a fresh (auto-refreshed if expired) access token on every connect/reconnect.
            fetch('/api/chat-token', { cache: 'no-store' })
              .then((r) => (r.ok ? r.json() : null))
              .then((data: { accessToken?: string } | null) => {
                cb({ token: data?.accessToken ?? accessToken });
              })
              .catch(() => cb({ token: accessToken }));
          },
          transports: ['websocket', 'polling'],
          reconnection: true,
        });
        socketRef.current = socket;

        const joinActiveRoom = () => {
          const convId = activeIdRef.current;
          if (!convId || !socket?.connected) return;
          socket.emit(
            CHAT_EVENTS.JOIN_CONVERSATION,
            { conversationId: convId },
            (ack: SocketAck) => {
              if (!ack?.ok) {
                setTimeout(() => {
                  if (activeIdRef.current === convId && socket?.connected) {
                    socket.emit(CHAT_EVENTS.JOIN_CONVERSATION, {
                      conversationId: convId,
                    });
                  }
                }, 500);
              }
            },
          );
        };

        socket.on('connect', () => {
          setConnected(true);
          joinActiveRoom();
          // Re-sync messages & sidebar after any reconnect so nothing is missed.
          void refreshConversations();
          const convId = activeIdRef.current;
          if (convId) {
            listMessagesAction(convId)
              .then((res) => {
                if (activeIdRef.current !== convId) return;
                setMessages((prev) => {
                  const byId = new Map(prev.map((m) => [m.id, m]));
                  for (const m of res.items) byId.set(m.id, m);
                  return Array.from(byId.values()).sort((a, b) =>
                    a.createdAt.localeCompare(b.createdAt),
                  );
                });
              })
              .catch(() => undefined);
          }
        });

        socket.on('connect_error', () => {
          setConnected(false);
        });

        socket.on('disconnect', () => {
          setConnected(false);
        });

        socket.on(CHAT_EVENTS.NEW_MESSAGE, (msg: Message) => {
          if (msg.conversationId === activeIdRef.current) {
            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg];
            });
            if (msg.senderId !== currentUserId) {
              void markConversationRead(msg.conversationId, msg.createdAt);
            }
          }
        });

        socket.on(
          CHAT_EVENTS.CONVERSATION_UPDATED,
          (payload: {
            conversationId: string;
            lastMessage?: Message;
            readByUserId?: string;
            lastReadAt?: string;
          }) => {
            if (
              payload.lastMessage &&
              payload.conversationId === activeIdRef.current
            ) {
              const incoming = payload.lastMessage;
              setMessages((msgPrev) =>
                msgPrev.some((m) => m.id === incoming.id)
                  ? msgPrev
                  : [...msgPrev, incoming],
              );
            }
            setConversations((prev) => {
              const exists = prev.some((c) => c.id === payload.conversationId);
              if (!exists) {
                void refreshConversations();
                return prev;
              }
              const updated = prev.map((c) => {
                if (c.id !== payload.conversationId) return c;
                if (payload.lastMessage) {
                  const incoming = payload.lastMessage;
                  const isOther = incoming.senderId !== currentUserId;
                  const isOpen =
                    payload.conversationId === activeIdRef.current;
                  return {
                    ...c,
                    lastMessage: incoming,
                    lastMessageAt: incoming.createdAt,
                    unreadCount: isOther && !isOpen ? c.unreadCount + 1 : 0,
                  };
                }
                if (payload.readByUserId === currentUserId) {
                  return { ...c, unreadCount: 0 };
                }
                return c;
              });
              return [...updated].sort((a, b) =>
                (b.lastMessageAt ?? b.updatedAt).localeCompare(
                  a.lastMessageAt ?? a.updatedAt,
                ),
              );
            });
          },
        );

        socket.on(CHAT_EVENTS.CONVERSATION_READ, (receipt: ReadReceiptPayload) => {
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== receipt.conversationId) return c;
              return {
                ...c,
                participants: c.participants.map((p) =>
                  p.userId === receipt.userId
                    ? { ...p, lastReadAt: receipt.lastReadAt }
                    : p,
                ),
              };
            }),
          );
        });

        socket.on(CHAT_EVENTS.USER_TYPING, (event: TypingEventPayload) => {
          if (event.userId === currentUserId) return;
          setTypingByConv((prev) => {
            const current = { ...(prev[event.conversationId] ?? {}) };
            if (event.isTyping) {
              current[event.userId] = event.name ?? 'Someone';
            } else {
              delete current[event.userId];
            }
            return { ...prev, [event.conversationId]: current };
          });
        });

        socket.on(CHAT_EVENTS.PRESENCE_UPDATE, (event: PresenceUpdatePayload) => {
          setConversations((prev) =>
            prev.map((c) => ({
              ...c,
              participants: c.participants.map((p) =>
                p.userId === event.userId ? { ...p, online: event.online } : p,
              ),
            })),
          );
        });
      } catch {
        setConnected(false);
      }
    })();

    return () => {
      cancelled = true;
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      socket?.disconnect();
      socketRef.current = null;
    };
  }, [currentUserId, markConversationRead, refreshConversations]);

  // Join room & fetch message history when activeId changes
  useEffect(() => {
    if (!activeId) {
      return;
    }

    let active = true;
    const convId = activeId;
    const socket = socketRef.current;

    if (socket?.connected) {
      socket.emit(CHAT_EVENTS.JOIN_CONVERSATION, { conversationId: convId });
    }

    const load = async () => {
      setLoadingMessages(true);
      setError(null);
      try {
        const res = await listMessagesAction(convId);
        if (!active) return;
        setMessages(res.items);
        setHasMore(res.hasMore);
        setNextCursor(res.nextCursor);
        const latest = res.items[res.items.length - 1];
        void markConversationRead(convId, latest?.createdAt);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Unable to load messages.',
          );
        }
      } finally {
        if (active) setLoadingMessages(false);
      }
    };
    void load();

    return () => {
      active = false;
      if (socket?.connected) {
        socket.emit(CHAT_EVENTS.LEAVE_CONVERSATION, { conversationId: convId });
      }
    };
  }, [activeId, markConversationRead]);

  // Auto-scroll to latest message
  useEffect(() => {
    if (!loadingMessages && !loadingOlder) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, activeId, loadingMessages, loadingOlder]);

  // Load older messages
  async function handleLoadOlder() {
    if (!activeId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const res = await listMessagesAction(activeId, nextCursor);
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const older = res.items.filter((m) => !existingIds.has(m.id));
        return [...older, ...prev];
      });
      setHasMore(res.hasMore);
      setNextCursor(res.nextCursor);
    } finally {
      setLoadingOlder(false);
    }
  }

  function handleDraftChange(val: string) {
    setDraft(val);
    const socket = socketRef.current;
    if (!socket?.connected || !activeId) return;

    if (val.trim() && !isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit(CHAT_EVENTS.TYPING_START, { conversationId: activeId });
    }

    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        socket.emit(CHAT_EVENTS.TYPING_STOP, { conversationId: activeId });
      }
    }, 1500);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !activeId || sending) return;

    setDraft('');
    setError(null);
    setSending(true);

    const socket = socketRef.current;
    if (isTypingRef.current && socket?.connected) {
      isTypingRef.current = false;
      socket.emit(CHAT_EVENTS.TYPING_STOP, { conversationId: activeId });
    }

    try {
      if (socket?.connected) {
        await new Promise<void>((resolve, reject) => {
          socket.emit(
            CHAT_EVENTS.SEND_MESSAGE,
            { conversationId: activeId, body },
            (ack: SocketAck<Message>) => {
              if (ack?.ok && ack.data) {
                setMessages((prev) =>
                  prev.some((m) => m.id === ack.data?.id)
                    ? prev
                    : [...prev, ack.data as Message],
                );
                resolve();
              } else {
                reject(new Error(ack?.error ?? 'Failed to send message'));
              }
            },
          );
        });
      } else {
        const msg = await sendMessageAction(activeId, body);
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
        );
      }
    } catch (err) {
      setDraft(body);
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  // Search travelers for new DM
  useEffect(() => {
    if (!newDmOpen) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearchingUsers(true);
      searchChatUsersAction(userQuery)
        .then((users) => {
          if (active) setUserResults(users);
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setSearchingUsers(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [newDmOpen, userQuery]);

  async function handleStartDm(targetUserId: string) {
    try {
      const conv = await openDirectChatAction(targetUserId);
      setConversations((prev) => {
        if (prev.some((c) => c.id === conv.id)) return prev;
        return [conv, ...prev];
      });
      setActiveId(conv.id);
      setMobileShowThread(true);
      setNewDmOpen(false);
      setUserQuery('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to start conversation.',
      );
    }
  }

  const typingNames = useMemo(() => {
    if (!activeId) return [];
    return Object.values(typingByConv[activeId] ?? {});
  }, [activeId, typingByConv]);

  // Compute read receipt for the latest message sent by current user
  const lastOwnMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.senderId === currentUserId) {
        return messages[i]?.id ?? null;
      }
    }
    return null;
  }, [messages, currentUserId]);

  const seenByOthers = useMemo(() => {
    if (!activeConversation || !lastOwnMessageId) return [];
    const targetMsg = messages.find((m) => m.id === lastOwnMessageId);
    if (!targetMsg) return [];
    const msgTime = new Date(targetMsg.createdAt).getTime();
    return activeConversation.participants
      .filter((p) => p.userId !== currentUserId && p.lastReadAt)
      .filter((p) => new Date(p.lastReadAt as string).getTime() >= msgTime)
      .map((p) => p.name?.trim() || p.email.split('@')[0] || 'Traveler');
  }, [activeConversation, lastOwnMessageId, messages, currentUserId]);

  return (
    <div className="flex h-[calc(100dvh-11rem)] min-h-[520px] overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      {/* Left Sidebar: Conversations */}
      <aside
        className={`flex w-full shrink-0 flex-col border-r border-border md:w-80 ${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                connected ? 'bg-emerald-500' : 'bg-muted-foreground/40'
              }`}
              title={connected ? 'Live connected' : 'Connecting...'}
            />
            <span className="text-sm font-semibold">Conversations</span>
          </div>
          <div className="flex items-center gap-1.5">
            {notifPermission === 'default' || notifPermission === 'granted' ? (
              <button
                type="button"
                onClick={() => void requestDesktopAlerts()}
                title={
                  notifPermission === 'granted'
                    ? 'Desktop message alerts enabled'
                    : 'Enable desktop message alerts'
                }
                aria-label={
                  notifPermission === 'granted'
                    ? 'Desktop message alerts enabled'
                    : 'Enable desktop message alerts'
                }
                className={`inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border transition-colors hover:bg-muted ${
                  notifPermission === 'granted'
                    ? 'text-primary'
                    : 'text-muted-foreground'
                }`}
              >
                {notifPermission === 'granted' ? (
                  <BellRing className="h-3.5 w-3.5" />
                ) : (
                  <Bell className="h-3.5 w-3.5" />
                )}
              </button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              className="h-8 gap-1.5 px-2.5 text-xs"
              onClick={() => setNewDmOpen(true)}
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New DM
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {conversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
              <Users className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm font-medium">No chats yet</p>
              <p className="text-xs text-muted-foreground">
                Start a direct message with a traveler or open a Trip Chat from
                any itinerary.
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-2 h-8 text-xs"
                onClick={() => setNewDmOpen(true)}
              >
                Message a traveler
              </Button>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {conversations.map((conv) => {
                const title = getDisplayTitle(conv, currentUserId);
                const isActive = conv.id === activeId;
                const otherOnline =
                  conv.type === 'DIRECT'
                    ? conv.participants.some(
                        (p) => p.userId !== currentUserId && p.online,
                      )
                    : conv.participants.filter(
                        (p) => p.userId !== currentUserId && p.online,
                      ).length > 0;
                const convTyping = Object.values(typingByConv[conv.id] ?? {});

                return (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(conv.id);
                        setMobileShowThread(true);
                      }}
                      className={`flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 ${
                        isActive ? 'bg-primary/10' : ''
                      }`}
                    >
                      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                        {conv.type === 'TRIP' ? (
                          <MapIcon className="h-4 w-4" />
                        ) : (
                          getAvatarLabel(title)
                        )}
                        {otherOnline ? (
                          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-card bg-emerald-500" />
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-sm font-semibold">
                            {title}
                          </span>
                          <span className="shrink-0 text-[11px] text-muted-foreground">
                            {formatTime(conv.lastMessageAt)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="truncate text-xs text-muted-foreground">
                            {convTyping.length > 0
                              ? `${convTyping[0]} is typing...`
                              : conv.lastMessage
                                ? conv.lastMessage.body
                                : conv.type === 'TRIP'
                                  ? `Trip chat · ${conv.participants.length} members`
                                  : 'No messages yet'}
                          </p>
                          {conv.unreadCount > 0 ? (
                            <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground">
                              {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Right Pane: Active Thread */}
      <section
        className={`flex min-w-0 flex-1 flex-col ${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!activeConversation ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <MessageSquarePlus className="h-10 w-10 text-muted-foreground/50" />
            <p className="text-sm font-semibold">Select a conversation</p>
            <p className="text-xs text-muted-foreground">
              Choose a chat from the sidebar or start a new direct message.
            </p>
          </div>
        ) : (
          <>
            {/* Thread header */}
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  className="rounded-md p-1 text-muted-foreground hover:bg-muted md:hidden"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                  {activeConversation.type === 'TRIP' ? (
                    <MapIcon className="h-4 w-4" />
                  ) : (
                    getAvatarLabel(
                      getDisplayTitle(activeConversation, currentUserId),
                    )
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold">
                    {getDisplayTitle(activeConversation, currentUserId)}
                  </h2>
                  <p className="truncate text-xs text-muted-foreground">
                    {typingNames.length > 0
                      ? `${typingNames.join(', ')} typing...`
                      : activeConversation.type === 'TRIP'
                        ? `${activeConversation.tripDestination ?? 'Trip'} · ${activeConversation.participants.length} members`
                        : activeConversation.participants.some(
                              (p) => p.userId !== currentUserId && p.online,
                            )
                          ? 'Online'
                          : 'Offline'}
                  </p>
                </div>
              </div>
            </div>

            {/* Messages list */}
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              {hasMore ? (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={loadingOlder}
                    onClick={() => void handleLoadOlder()}
                  >
                    {loadingOlder ? 'Loading...' : 'Load earlier messages'}
                  </Button>
                </div>
              ) : null}

              {loadingMessages ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </div>
              ) : messages.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No messages yet. Say hi!
                </p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderId === currentUserId;
                  const showSeen =
                    isMine &&
                    msg.id === lastOwnMessageId &&
                    seenByOthers.length > 0;
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      {!isMine && activeConversation.type === 'TRIP' ? (
                        <span className="mb-1 px-1 text-[11px] font-medium text-muted-foreground">
                          {msg.sender.name ?? msg.sender.email.split('@')[0]}
                        </span>
                      ) : null}
                      <div
                        className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                          isMine
                            ? 'rounded-br-sm bg-primary text-primary-foreground'
                            : 'rounded-bl-sm bg-muted text-foreground'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {msg.body}
                        </p>
                      </div>
                      <div className="mt-1 flex items-center gap-1 px-1 text-[10px] text-muted-foreground">
                        <span>{formatTime(msg.createdAt)}</span>
                        {showSeen ? (
                          <span className="inline-flex items-center gap-0.5 text-primary">
                            <CheckCheck className="h-3 w-3" />
                            Seen
                            {activeConversation.type === 'TRIP'
                              ? ` by ${seenByOthers.join(', ')}`
                              : ''}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {error ? (
              <p className="border-t border-border bg-red-500/10 px-4 py-1.5 text-xs text-red-600">
                {error}
              </p>
            ) : null}

            {/* Composer */}
            <form
              onSubmit={(e) => void handleSend(e)}
              className="flex items-center gap-2 border-t border-border p-3"
            >
              <Input
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                placeholder="Write a message..."
                maxLength={2000}
                className="flex-1"
              />
              <Button
                type="submit"
                disabled={!draft.trim() || sending}
                className="shrink-0 gap-1.5"
              >
                <Send className="h-4 w-4" />
                Send
              </Button>
            </form>
          </>
        )}
      </section>

      {/* New Direct Message Modal */}
      {newDmOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setNewDmOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-card p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-semibold">New direct message</h3>
              <button
                type="button"
                onClick={() => setNewDmOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={userQuery}
                onChange={(e) => setUserQuery(e.target.value)}
                placeholder="Search travelers by name or email..."
                className="pl-9"
                autoFocus
              />
            </div>
            <div className="max-h-72 overflow-y-auto">
              {searchingUsers ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                </div>
              ) : userResults.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No matching travelers found.
                </p>
              ) : (
                <ul className="divide-y divide-border/60">
                  {userResults.map((u) => (
                    <li key={u.id}>
                      <button
                        type="button"
                        onClick={() => void handleStartDm(u.id)}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-muted"
                      >
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                          {getAvatarLabel(u.name ?? u.email)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {u.name ?? u.email}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {u.email}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
