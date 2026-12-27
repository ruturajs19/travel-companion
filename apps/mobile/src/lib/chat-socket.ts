import { io, type Socket } from 'socket.io-client';
import { getApiBaseUrl, getSocketUrl } from './config';
import { loadTokens, saveTokens } from './token-storage';
import type { AuthTokens } from '@travel-companion/contracts';

async function getFreshAccessToken(): Promise<string | null> {
  const tokens = await loadTokens();
  if (!tokens) return null;

  // Try to decode JWT exp safely without extra dependencies; refresh if within 30s of expiring.
  try {
    const parts = tokens.accessToken.split('.');
    if (parts.length === 3 && parts[1]) {
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
      const payload = JSON.parse(atob(padded)) as { exp?: number };
      if (payload.exp && payload.exp * 1000 - Date.now() > 30_000) {
        return tokens.accessToken;
      }
    }
  } catch {
    // Fall through to refresh if decode fails
  }

  try {
    const res = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: tokens.refreshToken }),
    });
    if (!res.ok) return tokens.accessToken;
    const next = (await res.json()) as AuthTokens;
    await saveTokens(next);
    return next.accessToken;
  } catch {
    return tokens.accessToken;
  }
}

export async function connectChatSocket(): Promise<Socket | null> {
  const initialToken = await getFreshAccessToken();
  if (!initialToken) return null;

  return io(`${getSocketUrl()}/chat`, {
    auth: (cb) => {
      void getFreshAccessToken().then((token) => {
        cb({ token: token ?? initialToken });
      });
    },
    transports: ['websocket', 'polling'],
    reconnection: true,
  });
}
