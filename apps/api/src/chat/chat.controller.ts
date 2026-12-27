import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  chatUsersQuerySchema,
  createDirectConversationSchema,
  markReadSchema,
  messagesQuerySchema,
  sendMessageSchema,
  type ChatUser,
  type ChatUsersQuery,
  type ConversationSummary,
  type CreateDirectConversationRequest,
  type MarkReadRequest,
  type Message,
  type MessagesQuery,
  type PaginatedMessages,
  type ReadReceiptPayload,
  type SendMessageRequest,
  type UnreadCountResponse,
} from '@travel-companion/contracts';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import type { AuthenticatedUser } from '../auth/jwt.strategy.js';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe.js';
import { ChatGateway } from './chat.gateway.js';
import { ChatService } from './chat.service.js';

@Controller({ path: 'chat', version: '1' })
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly gateway: ChatGateway,
  ) {}

  @Get('conversations')
  listConversations(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<ConversationSummary[]> {
    return this.chat.listConversations(user.id, this.gateway.getOnlineUserIds());
  }

  @Post('conversations/direct')
  getOrCreateDirect(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createDirectConversationSchema))
    body: CreateDirectConversationRequest,
  ): Promise<ConversationSummary> {
    return this.chat.getOrCreateDirectConversation(
      user.id,
      body.targetUserId,
      this.gateway.getOnlineUserIds(),
    );
  }

  @Post('conversations/trip/:tripId')
  getOrCreateTrip(
    @CurrentUser() user: AuthenticatedUser,
    @Param('tripId') tripId: string,
  ): Promise<ConversationSummary> {
    return this.chat.getOrCreateTripConversation(
      user.id,
      tripId,
      this.gateway.getOnlineUserIds(),
    );
  }

  @Get('conversations/:id')
  getConversation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ): Promise<ConversationSummary> {
    return this.chat.getConversation(
      user.id,
      id,
      this.gateway.getOnlineUserIds(),
    );
  }

  @Get('conversations/:id/messages')
  listMessages(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Query(new ZodValidationPipe(messagesQuerySchema))
    query: MessagesQuery,
  ): Promise<PaginatedMessages> {
    return this.chat.listMessages(user.id, id, query);
  }

  @Post('conversations/:id/messages')
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(sendMessageSchema))
    body: SendMessageRequest,
  ): Promise<Message> {
    const message = await this.chat.sendMessage(user.id, id, body.body);
    await this.gateway.emitNewMessage(message);
    return message;
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.OK)
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(markReadSchema))
    body: MarkReadRequest,
  ): Promise<ReadReceiptPayload> {
    const receipt = await this.chat.markAsRead(
      user.id,
      id,
      body.upToCreatedAt,
    );
    await this.gateway.emitReadReceipt(receipt);
    return receipt;
  }

  @Get('unread-count')
  async unreadCount(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<UnreadCountResponse> {
    const total = await this.chat.getTotalUnreadCount(user.id);
    return { total };
  }

  @Get('users')
  searchUsers(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(chatUsersQuerySchema))
    query: ChatUsersQuery,
  ): Promise<ChatUser[]> {
    return this.chat.searchUsers(user.id, query.q);
  }
}
