import { Ionicons } from '@expo/vector-icons';
import { CHAT_EVENTS, type Message } from '@travel-companion/contracts';
import { type Href, usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Socket } from 'socket.io-client';
import { Radius, Spacing, usePalette } from '@/constants/palette';
import { useAuth } from '@/context/auth-context';
import { connectChatSocket } from '@/lib/chat-socket';
import { notifyUnreadRefresh } from '@/lib/unread-events';

interface BannerItem {
  id: string;
  conversationId: string;
  senderName: string;
  body: string;
}

export function ChatNotifier(): React.ReactElement | null {
  const { user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const palette = usePalette();

  const pathnameRef = useRef(pathname);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const translateY = useRef(new Animated.Value(-140)).current;
  const [banner, setBanner] = useState<BannerItem | null>(null);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  const dismiss = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    Animated.timing(translateY, {
      toValue: -140,
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      setBanner(null);
    });
  };

  useEffect(() => {
    if (!user) return;
    let active = true;
    let socket: Socket | null = null;

    const showBanner = (msg: Message) => {
      const senderName =
        msg.sender.name?.trim() || msg.sender.email.split('@')[0] || 'Traveler';

      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }

      setBanner({
        id: msg.id,
        conversationId: msg.conversationId,
        senderName,
        body: msg.body,
      });

      translateY.setValue(-140);
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        damping: 18,
        stiffness: 180,
      }).start();

      hideTimerRef.current = setTimeout(() => {
        Animated.timing(translateY, {
          toValue: -140,
          duration: 200,
          useNativeDriver: true,
        }).start(() => {
          setBanner((cur) => (cur?.id === msg.id ? null : cur));
        });
      }, 5000);
    };

    void connectChatSocket().then((s) => {
      if (!s || !active) {
        s?.disconnect();
        return;
      }
      socket = s;

      s.on(CHAT_EVENTS.NEW_MESSAGE, (msg: Message) => {
        if (msg.senderId === user.id) return;
        notifyUnreadRefresh();

        const currentPath = pathnameRef.current;
        if (currentPath !== `/chat/${msg.conversationId}`) {
          showBanner(msg);
        }
      });

      s.on(CHAT_EVENTS.CONVERSATION_UPDATED, () => {
        notifyUnreadRefresh();
      });
    });

    return () => {
      active = false;
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      socket?.disconnect();
    };
  }, [user, translateY]);

  if (!user || !banner) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          top: Math.max(insets.top, Spacing.sm) + 4,
          transform: [{ translateY }],
        },
      ]}
    >
      <Pressable
        onPress={() => {
          const targetId = banner.conversationId;
          dismiss();
          router.push(`/chat/${targetId}` as Href);
        }}
        style={[
          styles.banner,
          {
            backgroundColor: palette.card,
            borderColor: palette.accentBorder,
          },
        ]}
      >
        <View
          style={[styles.iconWrap, { backgroundColor: palette.accent }]}
        >
          <Ionicons name="chatbubble" size={18} color={palette.primary} />
        </View>
        <View style={styles.textWrap}>
          <Text
            style={[styles.title, { color: palette.foreground }]}
            numberOfLines={1}
          >
            {banner.senderName}
          </Text>
          <Text
            style={[styles.body, { color: palette.mutedForeground }]}
            numberOfLines={2}
          >
            {banner.body}
          </Text>
        </View>
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          hitSlop={10}
          accessibilityLabel="Dismiss notification"
        >
          <Ionicons name="close" size={18} color={palette.mutedForeground} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: Spacing.md,
    right: Spacing.md,
    zIndex: 1000,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 8,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  body: {
    fontSize: 12,
    lineHeight: 16,
  },
});
