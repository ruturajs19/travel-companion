import type {
  ChatUser,
  ConversationSummary,
  Message,
  PaginatedMessages,
  ReadReceiptPayload,
  UnreadCountResponse,
} from '@travel-companion/contracts';
import { apiFetch } from './api-client';

export function listConversationsRequest(
  accessToken: string,
): Promise<ConversationSummary[]> {
  return apiFetch<ConversationSummary[]>('/chat/conversations', {
    token: accessToken,
    cache: 'no-store',
  });
}

export function getConversationRequest(
  accessToken: string,
  conversationId: string,
): Promise<ConversationSummary> {
  return apiFetch<ConversationSummary>(`/chat/conversations/${conversationId}`, {
    token: accessToken,
    cache: 'no-store',
  });
}

export function openDirectChatRequest(
  accessToken: string,
  targetUserId: string,
): Promise<ConversationSummary> {
  return apiFetch<ConversationSummary>('/chat/conversations/direct', {
    token: accessToken,
    method: 'POST',
    body: { targetUserId },
    cache: 'no-store',
  });
}

export function openTripChatRequest(
  accessToken: string,
  tripId: string,
): Promise<ConversationSummary> {
  return apiFetch<ConversationSummary>(`/chat/conversations/trip/${tripId}`, {
    token: accessToken,
    method: 'POST',
    cache: 'no-store',
  });
}

export function listMessagesRequest(
  accessToken: string,
  conversationId: string,
  params?: { before?: string; limit?: number },
): Promise<PaginatedMessages> {
  const query = new URLSearchParams();
  if (params?.before) query.set('before', params.before);
  if (params?.limit) query.set('limit', String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedMessages>(
    `/chat/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`,
    {
      token: accessToken,
      cache: 'no-store',
    },
  );
}

export function sendMessageRequest(
  accessToken: string,
  conversationId: string,
  body: string,
): Promise<Message> {
  return apiFetch<Message>(`/chat/conversations/${conversationId}/messages`, {
    token: accessToken,
    method: 'POST',
    body: { body },
    cache: 'no-store',
  });
}

export function markConversationReadRequest(
  accessToken: string,
  conversationId: string,
  upToCreatedAt?: string,
): Promise<ReadReceiptPayload> {
  return apiFetch<ReadReceiptPayload>(
    `/chat/conversations/${conversationId}/read`,
    {
      token: accessToken,
      method: 'POST',
      body: upToCreatedAt ? { upToCreatedAt } : {},
      cache: 'no-store',
    },
  );
}

export function getUnreadCountRequest(
  accessToken: string,
): Promise<UnreadCountResponse> {
  return apiFetch<UnreadCountResponse>('/chat/unread-count', {
    token: accessToken,
    cache: 'no-store',
  });
}

export function searchChatUsersRequest(
  accessToken: string,
  q: string,
): Promise<ChatUser[]> {
  const query = new URLSearchParams({ q });
  return apiFetch<ChatUser[]>(`/chat/users?${query.toString()}`, {
    token: accessToken,
    cache: 'no-store',
  });
}
