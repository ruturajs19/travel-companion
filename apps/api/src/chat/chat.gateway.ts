import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import {
  CHAT_EVENTS,
  markReadSchema,
  sendMessageSchema,
  type Message,
  type PresenceUpdatePayload,
  type ReadReceiptPayload,
  type SocketAck,
  type TypingEventPayload,
} from '@travel-companion/contracts';
import type { Server, Socket } from 'socket.io';
import type { AccessTokenPayload } from '../auth/token.service.js';
import type { AppConfig } from '../config/configuration.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ChatService } from './chat.service.js';

interface SocketUserData {
  id: string;
  email: string;
  name: string | null;
}

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: true,
    credentials: true,
  },
})
export class ChatGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(ChatGateway.name);
  private readonly onlineSockets = new Map<string, Set<string>>();

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly prisma: PrismaService,
    private readonly chat: ChatService,
  ) {}

  getOnlineUserIds(): Set<string> {
    return new Set(this.onlineSockets.keys());
  }

  private extractToken(client: Socket): string | null {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken.trim();
    }
    const header = client.handshake.headers.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      return header.slice(7).trim();
    }
    return null;
  }

  private userRoom(userId: string): string {
    return `user:${userId}`;
  }

  private convRoom(conversationId: string): string {
    return `conv:${conversationId}`;
  }

  afterInit(server: Server): void {
    // Authenticate in Socket.IO middleware so socket.data.user and user:<id>
    // room are guaranteed to be ready BEFORE the client receives 'connect'
    // and emits conversation:join / message:send.
    server.use((socket: Socket, next: (err?: Error) => void) => {
      void this.authenticateSocket(socket, next);
    });
  }

  private async authenticateSocket(
    client: Socket,
    next: (err?: Error) => void,
  ): Promise<void> {
    const origin = client.handshake.headers.origin;
    const allowedOrigins = this.config.get('corsOrigins', { infer: true });
    if (
      origin &&
      this.config.get('nodeEnv', { infer: true }) === 'production' &&
      !allowedOrigins.includes(origin)
    ) {
      this.logger.warn(`Rejected chat socket from disallowed origin: ${origin}`);
      next(new Error('Disallowed origin'));
      return;
    }

    const token = this.extractToken(client);
    if (!token) {
      next(new Error('Unauthorized'));
      return;
    }

    try {
      const secret = this.config.get('auth', { infer: true }).accessTokenSecret;
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret,
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, name: true },
      });

      if (!user) {
        next(new Error('Unauthorized'));
        return;
      }

      const socketUser: SocketUserData = {
        id: user.id,
        email: user.email,
        name: user.name,
      };
      client.data.user = socketUser;
      await client.join(this.userRoom(user.id));
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  }

  handleConnection(client: Socket): void {
    const user = client.data.user as SocketUserData | undefined;
    if (!user) {
      client.disconnect(true);
      return;
    }

    const existing = this.onlineSockets.get(user.id);
    const becameOnline = !existing || existing.size === 0;
    const sockets = existing ?? new Set<string>();
    sockets.add(client.id);
    this.onlineSockets.set(user.id, sockets);

    if (becameOnline) {
      this.broadcastPresence({ userId: user.id, online: true });
    }
  }

  handleDisconnect(client: Socket): void {
    const user = client.data.user as SocketUserData | undefined;
    if (!user) return;

    const sockets = this.onlineSockets.get(user.id);
    if (!sockets) return;

    sockets.delete(client.id);
    if (sockets.size === 0) {
      this.onlineSockets.delete(user.id);
      this.broadcastPresence({ userId: user.id, online: false });
    }
  }

  private broadcastPresence(payload: PresenceUpdatePayload): void {
    this.server.emit(CHAT_EVENTS.PRESENCE_UPDATE, payload);
  }

  async emitNewMessage(message: Message): Promise<void> {
    const participantIds = await this.chat.getParticipantIds(
      message.conversationId,
    );
    const rooms = [
      this.convRoom(message.conversationId),
      ...participantIds.map((id) => this.userRoom(id)),
    ];
    // Socket.IO automatically deduplicates sockets belonging to multiple rooms.
    this.server.to(rooms).emit(CHAT_EVENTS.NEW_MESSAGE, message);

    for (const participantId of participantIds) {
      this.server
        .to(this.userRoom(participantId))
        .emit(CHAT_EVENTS.CONVERSATION_UPDATED, {
          conversationId: message.conversationId,
          lastMessage: message,
        });
    }
  }

  async emitReadReceipt(receipt: ReadReceiptPayload): Promise<void> {
    this.server
      .to(this.convRoom(receipt.conversationId))
      .emit(CHAT_EVENTS.CONVERSATION_READ, receipt);

    this.server
      .to(this.userRoom(receipt.userId))
      .emit(CHAT_EVENTS.CONVERSATION_UPDATED, {
        conversationId: receipt.conversationId,
        readByUserId: receipt.userId,
        lastReadAt: receipt.lastReadAt,
      });
  }

  @SubscribeMessage(CHAT_EVENTS.JOIN_CONVERSATION)
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ): Promise<SocketAck<{ conversationId: string }>> {
    const user = client.data.user as SocketUserData | undefined;
    if (!user || !payload?.conversationId) {
      return { ok: false, error: 'Invalid join request' };
    }

    try {
      await this.chat.assertParticipant(user.id, payload.conversationId);
      await client.join(this.convRoom(payload.conversationId));
      return { ok: true, data: { conversationId: payload.conversationId } };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Forbidden',
      };
    }
  }

  @SubscribeMessage(CHAT_EVENTS.LEAVE_CONVERSATION)
  async handleLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ): Promise<SocketAck> {
    if (payload?.conversationId) {
      await client.leave(this.convRoom(payload.conversationId));
    }
    return { ok: true };
  }

  @SubscribeMessage(CHAT_EVENTS.SEND_MESSAGE)
  async handleSendMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string; body?: string },
  ): Promise<SocketAck<Message>> {
    const user = client.data.user as SocketUserData | undefined;
    if (!user || !payload?.conversationId) {
      return { ok: false, error: 'Invalid message payload' };
    }

    const parsed = sendMessageSchema.safeParse({ body: payload.body });
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? 'Invalid message body',
      };
    }

    try {
      const message = await this.chat.sendMessage(
        user.id,
        payload.conversationId,
        parsed.data.body,
      );
      await this.emitNewMessage(message);
      return { ok: true, data: message };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to send message',
      };
    }
  }

  @SubscribeMessage(CHAT_EVENTS.TYPING_START)
  async handleTypingStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ): Promise<void> {
    const user = client.data.user as SocketUserData | undefined;
    if (!user || !payload?.conversationId) return;

    try {
      await this.chat.assertParticipant(user.id, payload.conversationId);
      const event: TypingEventPayload = {
        conversationId: payload.conversationId,
        userId: user.id,
        name: user.name,
        isTyping: true,
      };
      client
        .to(this.convRoom(payload.conversationId))
        .emit(CHAT_EVENTS.USER_TYPING, event);
    } catch {
      // ignore unauthorized typing events
    }
  }

  @SubscribeMessage(CHAT_EVENTS.TYPING_STOP)
  async handleTypingStop(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ): Promise<void> {
    const user = client.data.user as SocketUserData | undefined;
    if (!user || !payload?.conversationId) return;

    const event: TypingEventPayload = {
      conversationId: payload.conversationId,
      userId: user.id,
      name: user.name,
      isTyping: false,
    };
    client
      .to(this.convRoom(payload.conversationId))
      .emit(CHAT_EVENTS.USER_TYPING, event);
  }

  @SubscribeMessage(CHAT_EVENTS.MARK_READ)
  async handleMarkRead(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    payload: { conversationId?: string; upToCreatedAt?: string },
  ): Promise<SocketAck<ReadReceiptPayload>> {
    const user = client.data.user as SocketUserData | undefined;
    if (!user || !payload?.conversationId) {
      return { ok: false, error: 'Invalid read receipt payload' };
    }

    const parsed = markReadSchema.safeParse({
      upToCreatedAt: payload.upToCreatedAt,
    });
    if (!parsed.success) {
      return { ok: false, error: 'Invalid timestamp' };
    }

    try {
      const receipt = await this.chat.markAsRead(
        user.id,
        payload.conversationId,
        parsed.data.upToCreatedAt,
      );
      await this.emitReadReceipt(receipt);
      return { ok: true, data: receipt };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to mark read',
      };
    }
  }
}
