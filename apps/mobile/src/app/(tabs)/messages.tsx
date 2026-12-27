import { Ionicons } from '@expo/vector-icons';
import {
  CHAT_EVENTS,
  type ChatUser,
  type ConversationSummary,
  type Message,
  type PresenceUpdatePayload,
} from '@travel-companion/contracts';
import { type Href, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Socket } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';
import { chatApi } from '@/lib/api';
import { connectChatSocket } from '@/lib/chat-socket';

function formatTime(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function getTitle(conv: ConversationSummary, userId: string): string {
  if (conv.type === 'TRIP') {
    return conv.title ?? conv.tripDestination ?? 'Trip Chat';
  }
  const other = conv.participants.find((p) => p.userId !== userId);
  return other?.name?.trim() || other?.email || 'Direct Message';
}

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return label.slice(0, 2).toUpperCase();
}

export default function MessagesScreen(): React.ReactElement {
  const palette = usePalette();
  const router = useRouter();
  const { user } = useAuth();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [newDmOpen, setNewDmOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<ChatUser[]>([]);
  const [searching, setSearching] = useState(false);

  const loadConversations = useCallback(
    async (isRefresh = false) => {
      if (!user) {
        setLoading(false);
        return;
      }
      if (isRefresh) setRefreshing(true);
      try {
        const list = await chatApi.listConversations();
        setConversations(list);
      } catch {
        // keep prior list
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user],
  );

  useFocusEffect(
    useCallback(() => {
      void loadConversations(false);
    }, [loadConversations]),
  );

  useEffect(() => {
    if (!user) return;
    let active = true;
    let socket: Socket | null = null;

    void connectChatSocket().then((s) => {
      if (!s || !active) {
        s?.disconnect();
        return;
      }
      socket = s;

      s.on(
        CHAT_EVENTS.CONVERSATION_UPDATED,
        (payload: {
          conversationId: string;
          lastMessage?: Message;
          readByUserId?: string;
        }) => {
          setConversations((prev) => {
            if (!prev.some((c) => c.id === payload.conversationId)) {
              void loadConversations(false);
              return prev;
            }
            const next = prev.map((c) => {
              if (c.id !== payload.conversationId) return c;
              if (payload.lastMessage) {
                const isOther = payload.lastMessage.senderId !== user.id;
                return {
                  ...c,
                  lastMessage: payload.lastMessage,
                  lastMessageAt: payload.lastMessage.createdAt,
                  unreadCount: isOther ? c.unreadCount + 1 : 0,
                };
              }
              if (payload.readByUserId === user.id) {
                return { ...c, unreadCount: 0 };
              }
              return c;
            });
            return [...next].sort((a, b) =>
              (b.lastMessageAt ?? b.updatedAt).localeCompare(
                a.lastMessageAt ?? a.updatedAt,
              ),
            );
          });
        },
      );

      s.on(CHAT_EVENTS.PRESENCE_UPDATE, (event: PresenceUpdatePayload) => {
        setConversations((prev) =>
          prev.map((c) => ({
            ...c,
            participants: c.participants.map((p) =>
              p.userId === event.userId ? { ...p, online: event.online } : p,
            ),
          })),
        );
      });
    });

    return () => {
      active = false;
      socket?.disconnect();
    };
  }, [user, loadConversations]);

  useEffect(() => {
    if (!newDmOpen || !user) return;
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      chatApi
        .searchUsers(query)
        .then((res) => {
          if (active) setUsers(res);
        })
        .catch(() => undefined)
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [newDmOpen, query, user]);

  async function handleStartDm(targetUserId: string) {
    try {
      const conv = await chatApi.openDirect(targetUserId);
      setNewDmOpen(false);
      setQuery('');
      router.push(`/chat/${conv.id}` as Href);
    } catch {
      // ignore
    }
  }

  if (!user) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.background }]}>
        <Ionicons
          name="chatbubbles-outline"
          size={48}
          color={palette.mutedForeground}
        />
        <Text style={[styles.emptyTitle, { color: palette.foreground }]}>
          Sign in to chat
        </Text>
        <Text style={[styles.emptySub, { color: palette.mutedForeground }]}>
          Message fellow travelers and coordinate trip plans in real time.
        </Text>
        <Button
          title="Sign in"
          onPress={() => router.replace('/(auth)/sign-in')}
          style={{ marginTop: 8 }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: palette.background }]}>
      <View style={styles.topBar}>
        <Text style={[styles.topLabel, { color: palette.mutedForeground }]}>
          Direct messages & trip chats
        </Text>
        <Button
          title="New DM"
          size="sm"
          icon={
            <Ionicons
              name="create-outline"
              size={16}
              color={palette.primaryForeground}
            />
          }
          onPress={() => setNewDmOpen(true)}
        />
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadConversations(true)}
              tintColor={palette.primary}
            />
          }
          ListEmptyComponent={
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Ionicons
                name="chatbubbles-outline"
                size={34}
                color={palette.primary}
              />
              <Text style={[styles.emptyTitle, { color: palette.foreground }]}>
                No conversations yet
              </Text>
              <Text
                style={[styles.emptySub, { color: palette.mutedForeground }]}
              >
                Start a DM with another traveler or open Trip Chat from any
                itinerary.
              </Text>
              <Button
                title="Message a traveler"
                size="sm"
                onPress={() => setNewDmOpen(true)}
                style={{ marginTop: 8 }}
              />
            </View>
          }
          renderItem={({ item }) => {
            const title = getTitle(item, user.id);
            const otherOnline = item.participants.some(
              (p) => p.userId !== user.id && p.online,
            );
            return (
              <Pressable
                onPress={() => router.push(`/chat/${item.id}` as Href)}
                style={({ pressed }) => [
                  styles.row,
                  {
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    opacity: pressed ? 0.88 : 1,
                  },
                ]}
              >
                <View
                  style={[
                    styles.avatar,
                    { backgroundColor: palette.accent },
                  ]}
                >
                  {item.type === 'TRIP' ? (
                    <Ionicons name="map" size={20} color={palette.primary} />
                  ) : (
                    <Text
                      style={[styles.avatarText, { color: palette.primary }]}
                    >
                      {getInitials(title)}
                    </Text>
                  )}
                  {otherOnline ? <View style={styles.onlineDot} /> : null}
                </View>

                <View style={styles.rowBody}>
                  <View style={styles.rowTop}>
                    <Text
                      style={[styles.rowTitle, { color: palette.foreground }]}
                      numberOfLines={1}
                    >
                      {title}
                    </Text>
                    <Text
                      style={[
                        styles.rowTime,
                        { color: palette.mutedForeground },
                      ]}
                    >
                      {formatTime(item.lastMessageAt)}
                    </Text>
                  </View>
                  <View style={styles.rowBottom}>
                    <Text
                      style={[
                        styles.rowPreview,
                        { color: palette.mutedForeground },
                      ]}
                      numberOfLines={1}
                    >
                      {item.lastMessage
                        ? item.lastMessage.body
                        : item.type === 'TRIP'
                          ? `Trip chat · ${item.participants.length} members`
                          : 'No messages yet'}
                    </Text>
                    {item.unreadCount > 0 ? (
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: palette.primary },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: palette.primaryForeground },
                          ]}
                        >
                          {item.unreadCount > 99 ? '99+' : item.unreadCount}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      {/* New DM Modal */}
      <Modal
        visible={newDmOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setNewDmOpen(false)}
      >
        <View style={[styles.modalRoot, { backgroundColor: palette.background }]}>
          <View
            style={[styles.modalHeader, { borderBottomColor: palette.border }]}
          >
            <Text style={[styles.modalTitle, { color: palette.foreground }]}>
              New direct message
            </Text>
            <Pressable onPress={() => setNewDmOpen(false)}>
              <Ionicons name="close" size={24} color={palette.foreground} />
            </Pressable>
          </View>
          <View style={styles.modalBody}>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Ionicons
                name="search"
                size={18}
                color={palette.mutedForeground}
              />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search travelers by name or email..."
                placeholderTextColor={palette.mutedForeground}
                style={[styles.searchInput, { color: palette.foreground }]}
                autoFocus
              />
            </View>
            {searching ? (
              <ActivityIndicator
                color={palette.primary}
                style={{ marginTop: 24 }}
              />
            ) : (
              <FlatList
                data={users}
                keyExtractor={(u) => u.id}
                contentContainerStyle={{ gap: 8, paddingTop: 12 }}
                ListEmptyComponent={
                  <Text
                    style={{
                      textAlign: 'center',
                      color: palette.mutedForeground,
                      marginTop: 24,
                    }}
                  >
                    No matching travelers found.
                  </Text>
                }
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => void handleStartDm(item.id)}
                    style={[
                      styles.userRow,
                      {
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.avatarSm,
                        { backgroundColor: palette.accent },
                      ]}
                    >
                      <Text
                        style={[
                          styles.avatarTextSm,
                          { color: palette.primary },
                        ]}
                      >
                        {getInitials(item.name ?? item.email)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.rowTitle,
                          { color: palette.foreground },
                        ]}
                      >
                        {item.name ?? item.email}
                      </Text>
                      <Text
                        style={{
                          fontSize: 12,
                          color: palette.mutedForeground,
                        }}
                      >
                        {item.email}
                      </Text>
                    </View>
                  </Pressable>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  topLabel: { fontSize: 13, fontWeight: '500' },
  list: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxl,
    gap: Spacing.sm,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
    gap: 8,
  },
  emptyCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: Spacing.xl,
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.md,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptySub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarText: { fontSize: 14, fontWeight: '800' },
  onlineDot: {
    position: 'absolute',
    right: 1,
    bottom: 1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  rowBody: { flex: 1, gap: 4 },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  rowTime: { fontSize: 11 },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowPreview: { fontSize: 13, flex: 1 },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontSize: 10, fontWeight: '800' },
  modalRoot: { flex: 1 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.lg,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalBody: { flex: 1, padding: Spacing.lg },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: 12,
  },
  searchInput: { flex: 1, fontSize: 14 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  avatarSm: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTextSm: { fontSize: 12, fontWeight: '800' },
});
