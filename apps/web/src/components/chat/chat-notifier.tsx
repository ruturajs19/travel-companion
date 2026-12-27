'use client';

import { getUnreadCountAction } from '@/app/(app)/messages/actions';
import type { CurrentUser } from '@/lib/current-user';
import {
  CHAT_EVENTS,
  type Message,
} from '@travel-companion/contracts';
import { MessageCircle, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

interface ToastItem {
  id: string;
  conversationId: string;
  senderName: string;
  body: string;
}

declare global {
  interface Window {
    __tcActiveChatId?: string | null;
  }
}

function playNotificationChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now); // D5
    osc.frequency.setValueAtTime(880, now + 0.08); // A5
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
    setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 350);
  } catch {
    // Ignore autoplay/audio restrictions silently
  }
}

export function ChatNotifier({
  user,
}: {
  user: CurrentUser | null;
}): React.ReactElement | null {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!user) return;

    let cancelled = false;
    let socket: Socket | null = null;
    const timers = timersRef.current;

    const showToast = (msg: Message) => {
      const senderName =
        msg.sender.name?.trim() || msg.sender.email.split('@')[0] || 'Traveler';

      playNotificationChime();

      // Browser desktop notification when tab is hidden & permission granted
      if (
        typeof document !== 'undefined' &&
        document.hidden &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`New message from ${senderName}`, {
            body: msg.body,
            tag: `chat-${msg.conversationId}`,
          });
        } catch {
          // ignore
        }
      }

      const item: ToastItem = {
        id: msg.id,
        conversationId: msg.conversationId,
        senderName,
        body: msg.body,
      };

      setToasts((prev) => {
        if (prev.some((t) => t.id === item.id)) return prev;
        return [item, ...prev].slice(0, 3);
      });

      const timer = setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
        timers.delete(item.id);
      }, 6000);
      timers.set(item.id, timer);
    };

    const refreshUnread = () => {
      getUnreadCountAction()
        .then((total) => {
          if (!cancelled) {
            window.dispatchEvent(
              new CustomEvent('tc_chat_unread_changed', { detail: { total } }),
            );
          }
        })
        .catch(() => undefined);
    };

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

        socket.on(CHAT_EVENTS.NEW_MESSAGE, (msg: Message) => {
          if (msg.senderId === user.id) return;

          const onMessagesPage = pathnameRef.current.startsWith('/messages');
          const viewingSameConv =
            onMessagesPage && window.__tcActiveChatId === msg.conversationId;

          if (!viewingSameConv || (typeof document !== 'undefined' && document.hidden)) {
            showToast(msg);
          }
          if (!onMessagesPage) {
            refreshUnread();
          }
        });
      } catch {
        // ignore transient connection failure
      }
    })();

    return () => {
      cancelled = true;
      socket?.disconnect();
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, [user]);

  if (!user || toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-16 z-50 flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          className="pointer-events-auto flex items-start gap-3 rounded-xl border border-primary/30 bg-card p-3.5 shadow-xl"
        >
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {toast.senderName}
            </p>
            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
              {toast.body}
            </p>
            <Link
              href={`/messages?conversationId=${toast.conversationId}`}
              onClick={() =>
                setToasts((prev) => prev.filter((t) => t.id !== toast.id))
              }
              className="mt-1.5 inline-block text-xs font-semibold text-primary hover:underline"
            >
              Open chat →
            </Link>
          </div>
          <button
            type="button"
            onClick={() =>
              setToasts((prev) => prev.filter((t) => t.id !== toast.id))
            }
            aria-label="Dismiss message alert"
            className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
