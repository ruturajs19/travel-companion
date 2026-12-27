'use server';

import type {
  ChatUser,
  ConversationSummary,
  Message,
  PaginatedMessages,
} from '@travel-companion/contracts';
import {
  getUnreadCountRequest,
  listConversationsRequest,
  listMessagesRequest,
  markConversationReadRequest,
  openDirectChatRequest,
  openTripChatRequest,
  searchChatUsersRequest,
  sendMessageRequest,
} from '@/lib/chat-api';
import { executeWithAuth } from '@/lib/session';

export async function listConversationsAction(): Promise<
  ConversationSummary[]
> {
  return executeWithAuth((token) => listConversationsRequest(token));
}

export async function listMessagesAction(
  conversationId: string,
  before?: string,
): Promise<PaginatedMessages> {
  return executeWithAuth((token) =>
    listMessagesRequest(token, conversationId, { before, limit: 40 }),
  );
}

export async function sendMessageAction(
  conversationId: string,
  body: string,
): Promise<Message> {
  return executeWithAuth((token) =>
    sendMessageRequest(token, conversationId, body),
  );
}

export async function markReadAction(
  conversationId: string,
  upToCreatedAt?: string,
): Promise<void> {
  await executeWithAuth((token) =>
    markConversationReadRequest(token, conversationId, upToCreatedAt),
  );
}

export async function openDirectChatAction(
  targetUserId: string,
): Promise<ConversationSummary> {
  return executeWithAuth((token) => openDirectChatRequest(token, targetUserId));
}

export async function openTripChatAction(
  tripId: string,
): Promise<ConversationSummary> {
  return executeWithAuth((token) => openTripChatRequest(token, tripId));
}

export async function searchChatUsersAction(q: string): Promise<ChatUser[]> {
  return executeWithAuth((token) => searchChatUsersRequest(token, q));
}

export async function getUnreadCountAction(): Promise<number> {
  try {
    const res = await executeWithAuth((token) => getUnreadCountRequest(token));
    return res.total;
  } catch {
    return 0;
  }
}
