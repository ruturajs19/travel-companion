import { z } from 'zod';

export const conversationTypeSchema = z.enum(['DIRECT', 'TRIP']);
export type ConversationType = z.infer<typeof conversationTypeSchema>;

export const chatUserSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string().email(),
  image: z.string().nullable(),
});
export type ChatUser = z.infer<typeof chatUserSchema>;

export const conversationParticipantSchema = z.object({
  userId: z.string(),
  name: z.string().nullable(),
  email: z.string().email(),
  image: z.string().nullable(),
  lastReadAt: z.string().nullable(),
  joinedAt: z.string(),
  online: z.boolean().optional(),
});
export type ConversationParticipant = z.infer<
  typeof conversationParticipantSchema
>;

export const messageSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  senderId: z.string(),
  sender: chatUserSchema,
  body: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: z.string().nullable(),
});
export type Message = z.infer<typeof messageSchema>;

export const conversationSummarySchema = z.object({
  id: z.string(),
  type: conversationTypeSchema,
  title: z.string().nullable(),
  tripId: z.string().nullable(),
  tripDestination: z.string().nullable(),
  participants: z.array(conversationParticipantSchema),
  lastMessage: messageSchema.nullable(),
  lastMessageAt: z.string().nullable(),
  unreadCount: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ConversationSummary = z.infer<typeof conversationSummarySchema>;

export const createDirectConversationSchema = z.object({
  targetUserId: z.string().min(1),
});
export type CreateDirectConversationRequest = z.infer<
  typeof createDirectConversationSchema
>;

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1, 'Message cannot be empty').max(2000),
});
export type SendMessageRequest = z.infer<typeof sendMessageSchema>;

export const markReadSchema = z.object({
  upToCreatedAt: z.string().datetime().optional(),
});
export type MarkReadRequest = z.infer<typeof markReadSchema>;

export const messagesQuerySchema = z.object({
  before: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});
export type MessagesQuery = z.infer<typeof messagesQuerySchema>;

export const paginatedMessagesSchema = z.object({
  items: z.array(messageSchema),
  hasMore: z.boolean(),
  nextCursor: z.string().nullable(),
});
export type PaginatedMessages = z.infer<typeof paginatedMessagesSchema>;

export const unreadCountSchema = z.object({
  total: z.number().int().nonnegative(),
});
export type UnreadCountResponse = z.infer<typeof unreadCountSchema>;

export const chatUsersQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
});
export type ChatUsersQuery = z.infer<typeof chatUsersQuerySchema>;

export const CHAT_EVENTS = {
  // client -> server
  JOIN_CONVERSATION: 'conversation:join',
  LEAVE_CONVERSATION: 'conversation:leave',
  SEND_MESSAGE: 'message:send',
  TYPING_START: 'typing:start',
  TYPING_STOP: 'typing:stop',
  MARK_READ: 'message:read',

  // server -> client
  NEW_MESSAGE: 'message:new',
  CONVERSATION_UPDATED: 'conversation:updated',
  CONVERSATION_READ: 'conversation:read',
  USER_TYPING: 'user:typing',
  PRESENCE_UPDATE: 'presence:update',
} as const;

export interface TypingEventPayload {
  conversationId: string;
  userId: string;
  name: string | null;
  isTyping: boolean;
}

export interface ReadReceiptPayload {
  conversationId: string;
  userId: string;
  lastReadAt: string;
}

export interface PresenceUpdatePayload {
  userId: string;
  online: boolean;
}

export interface SocketAck<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}
