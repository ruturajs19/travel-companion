import { Ionicons } from '@expo/vector-icons';
import {
  CHAT_EVENTS,
  type ConversationSummary,
  type Message,
  type ReadReceiptPayload,
  type SocketAck,
  type TypingEventPayload,
} from '@travel-companion/contracts';
import { Stack, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Socket } from 'socket.io-client';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';
import { chatApi } from '@/lib/api';
import { connectChatSocket } from '@/lib/chat-socket';

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function ChatRoomScreen(): React.ReactElement {
  const { id } = useLocalSearchParams<{ id: string }>();
  const palette = usePalette();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();

  const [conversation, setConversation] = useState<ConversationSummary | null>(
    null,
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});

  const socketRef = useRef<Socket | null>(null);
  const listRef = useRef<FlatList<Message> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);

  const headerTitle = useMemo(() => {
    if (!conversation) return 'Chat';
    if (conversation.type === 'TRIP') {
      return conversation.title ?? conversation.tripDestination ?? 'Trip Chat';
    }
    const other = conversation.participants.find((p) => p.userId !== user?.id);
    return other?.name?.trim() || other?.email || 'Direct Message';
  }, [conversation, user?.id]);

  const markRead = useCallback(
    async (upToCreatedAt?: string) => {
      if (!id) return;
      const socket = socketRef.current;
      if (socket?.connected) {
        socket.emit(CHAT_EVENTS.MARK_READ, {
          conversationId: id,
          upToCreatedAt,
        });
      } else {
        await chatApi.markRead(id, upToCreatedAt).catch(() => undefined);
      }
    },
    [id],
  );

  useEffect(() => {
    if (!id || !user) return;
    let active = true;

    (async () => {
      try {
        const [conv, page] = await Promise.all([
          chatApi.getConversation(id),
          chatApi.listMessages(id, { limit: 50 }),
        ]);
        if (!active) return;
        setConversation(conv);
        setMessages(page.items);
        const latest = page.items[page.items.length - 1];
        void markRead(latest?.createdAt);
      } catch {
        // leave empty
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [id, user, markRead]);

  useEffect(() => {
    if (!id || !user) return;
    let active = true;
    let socket: Socket | null = null;

    void connectChatSocket().then((s) => {
      if (!s || !active) {
        s?.disconnect();
        return;
      }
      socket = s;
      socketRef.current = s;

      const joinAndSync = () => {
        s.emit(
          CHAT_EVENTS.JOIN_CONVERSATION,
          { conversationId: id },
          (ack: SocketAck) => {
            if (!ack?.ok) {
              setTimeout(() => {
                if (active && s.connected) {
                  s.emit(CHAT_EVENTS.JOIN_CONVERSATION, { conversationId: id });
                }
              }, 500);
            }
          },
        );
        // Re-sync messages on reconnect so nothing sent while disconnected is missed.
        chatApi
          .listMessages(id, { limit: 50 })
          .then((page) => {
            if (!active) return;
            setMessages((prev) => {
              const byId = new Map(prev.map((m) => [m.id, m]));
              for (const m of page.items) byId.set(m.id, m);
              return Array.from(byId.values()).sort((a, b) =>
                a.createdAt.localeCompare(b.createdAt),
              );
            });
          })
          .catch(() => undefined);
      };

      s.on('connect', joinAndSync);
      if (s.connected) {
        joinAndSync();
      }

      s.on(CHAT_EVENTS.NEW_MESSAGE, (msg: Message) => {
        if (msg.conversationId !== id) return;
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
        );
        if (msg.senderId !== user.id) {
          void markRead(msg.createdAt);
        }
      });

      s.on(
        CHAT_EVENTS.CONVERSATION_UPDATED,
        (payload: { conversationId: string; lastMessage?: Message }) => {
          if (payload.conversationId !== id || !payload.lastMessage) return;
          const incoming = payload.lastMessage;
          setMessages((prev) =>
            prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming],
          );
          if (incoming.senderId !== user.id) {
            void markRead(incoming.createdAt);
          }
        },
      );

      s.on(CHAT_EVENTS.USER_TYPING, (event: TypingEventPayload) => {
        if (event.conversationId !== id || event.userId === user.id) return;
        setTypingUsers((prev) => {
          const next = { ...prev };
          if (event.isTyping) {
            next[event.userId] = event.name ?? 'Someone';
          } else {
            delete next[event.userId];
          }
          return next;
        });
      });

      s.on(CHAT_EVENTS.CONVERSATION_READ, (receipt: ReadReceiptPayload) => {
        if (receipt.conversationId !== id) return;
        setConversation((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            participants: prev.participants.map((p) =>
              p.userId === receipt.userId
                ? { ...p, lastReadAt: receipt.lastReadAt }
                : p,
            ),
          };
        });
      });
    });

    return () => {
      active = false;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (socket) {
        socket.emit(CHAT_EVENTS.LEAVE_CONVERSATION, { conversationId: id });
        socket.disconnect();
      }
      socketRef.current = null;
    };
  }, [id, user, markRead]);

  function handleDraftChange(val: string) {
    setDraft(val);
    const socket = socketRef.current;
    if (!socket?.connected || !id) return;

    if (val.trim() && !isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit(CHAT_EVENTS.TYPING_START, { conversationId: id });
    }

    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        socket.emit(CHAT_EVENTS.TYPING_STOP, { conversationId: id });
      }
    }, 1500);
  }

  async function handleSend() {
    const body = draft.trim();
    if (!body || !id || sending) return;

    setDraft('');
    setSending(true);
    const socket = socketRef.current;
    if (isTypingRef.current && socket?.connected) {
      isTypingRef.current = false;
      socket.emit(CHAT_EVENTS.TYPING_STOP, { conversationId: id });
    }

    try {
      if (socket?.connected) {
        await new Promise<void>((resolve, reject) => {
          socket.emit(
            CHAT_EVENTS.SEND_MESSAGE,
            { conversationId: id, body },
            (ack: SocketAck<Message>) => {
              if (ack?.ok && ack.data) {
                setMessages((prev) =>
                  prev.some((m) => m.id === ack.data?.id)
                    ? prev
                    : [...prev, ack.data as Message],
                );
                resolve();
              } else {
                reject(new Error(ack?.error ?? 'Send failed'));
              }
            },
          );
        });
      } else {
        const msg = await chatApi.sendMessage(id, body);
        setMessages((prev) =>
          prev.some((m) => m.id === msg.id) ? prev : [...prev, msg],
        );
      }
    } catch {
      setDraft(body);
    } finally {
      setSending(false);
    }
  }

  const typingList = Object.values(typingUsers);
  const lastOwnId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]?.senderId === user?.id) return messages[i]?.id ?? null;
    }
    return null;
  }, [messages, user?.id]);

  const seenCount = useMemo(() => {
    if (!conversation || !lastOwnId || !user) return 0;
    const msg = messages.find((m) => m.id === lastOwnId);
    if (!msg) return 0;
    const time = new Date(msg.createdAt).getTime();
    return conversation.participants.filter(
      (p) =>
        p.userId !== user.id &&
        p.lastReadAt &&
        new Date(p.lastReadAt).getTime() >= time,
    ).length;
  }, [conversation, lastOwnId, messages, user]);

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: palette.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 92 : 0}
    >
      <Stack.Screen options={{ title: headerTitle }} />

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: true })
          }
          ListEmptyComponent={
            <Text
              style={{
                textAlign: 'center',
                color: palette.mutedForeground,
                marginTop: 40,
                fontSize: 14,
              }}
            >
              No messages yet. Say hi!
            </Text>
          }
          renderItem={({ item }) => {
            const isMine = item.senderId === user?.id;
            const showSeen = isMine && item.id === lastOwnId && seenCount > 0;
            return (
              <View
                style={[
                  styles.msgRow,
                  isMine ? styles.msgMine : styles.msgOther,
                ]}
              >
                {!isMine && conversation?.type === 'TRIP' ? (
                  <Text
                    style={[
                      styles.senderName,
                      { color: palette.mutedForeground },
                    ]}
                  >
                    {item.sender.name ?? item.sender.email.split('@')[0]}
                  </Text>
                ) : null}
                <View
                  style={[
                    styles.bubble,
                    {
                      backgroundColor: isMine
                        ? palette.primary
                        : palette.muted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.bubbleText,
                      {
                        color: isMine
                          ? palette.primaryForeground
                          : palette.foreground,
                      },
                    ]}
                  >
                    {item.body}
                  </Text>
                </View>
                <View style={styles.metaRow}>
                  <Text
                    style={[
                      styles.timeText,
                      { color: palette.mutedForeground },
                    ]}
                  >
                    {formatTime(item.createdAt)}
                  </Text>
                  {showSeen ? (
                    <Text style={[styles.seenText, { color: palette.primary }]}>
                      · Seen
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}

      {typingList.length > 0 ? (
        <Text
          style={[styles.typingBanner, { color: palette.mutedForeground }]}
        >
          {typingList.join(', ')} typing...
        </Text>
      ) : null}

      <View
        style={[
          styles.composer,
          {
            backgroundColor: palette.card,
            borderTopColor: palette.border,
            paddingBottom: Math.max(insets.bottom, Spacing.sm),
          },
        ]}
      >
        <TextInput
          value={draft}
          onChangeText={handleDraftChange}
          placeholder="Write a message..."
          placeholderTextColor={palette.mutedForeground}
          style={[
            styles.input,
            {
              color: palette.foreground,
              backgroundColor: palette.background,
              borderColor: palette.border,
            },
          ]}
          multiline
          maxLength={2000}
        />
        <Pressable
          onPress={() => void handleSend()}
          disabled={!draft.trim() || sending}
          style={[
            styles.sendBtn,
            {
              backgroundColor: palette.primary,
              opacity: !draft.trim() || sending ? 0.5 : 1,
            },
          ]}
          accessibilityLabel="Send message"
        >
          <Ionicons name="send" size={18} color={palette.primaryForeground} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: {
    padding: Spacing.lg,
    gap: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  msgRow: { gap: 3 },
  msgMine: { alignItems: 'flex-end' },
  msgOther: { alignItems: 'flex-start' },
  senderName: { fontSize: 11, fontWeight: '600', paddingHorizontal: 4 },
  bubble: {
    maxWidth: '80%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.lg,
  },
  bubbleText: { fontSize: 15, lineHeight: 20 },
  metaRow: { flexDirection: 'row', gap: 4, paddingHorizontal: 4 },
  timeText: { fontSize: 10 },
  seenText: { fontSize: 10, fontWeight: '700' },
  typingBanner: {
    fontSize: 12,
    fontStyle: 'italic',
    paddingHorizontal: Spacing.lg,
    paddingBottom: 4,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 110,
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 15,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
