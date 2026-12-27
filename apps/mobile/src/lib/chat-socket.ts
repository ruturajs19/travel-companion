import { io, type Socket } from 'socket.io-client';
import { getSocketUrl } from './config';
import { loadTokens } from './token-storage';

export async function connectChatSocket(): Promise<Socket | null> {
  const tokens = await loadTokens();
  if (!tokens?.accessToken) return null;

  return io(`${getSocketUrl()}/chat`, {
    auth: { token: tokens.accessToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
  });
}
