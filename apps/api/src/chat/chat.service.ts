import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type {
  ChatUser,
  ConversationSummary,
  Message,
  MessagesQuery,
  PaginatedMessages,
  ReadReceiptPayload,
} from '@travel-companion/contracts';
import { PrismaService } from '../prisma/prisma.service.js';

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  image: true,
} satisfies Prisma.UserSelect;

const CONVERSATION_INCLUDE = {
  trip: {
    select: {
      id: true,
      title: true,
      destination: true,
    },
  },
  participants: {
    include: {
      user: {
        select: USER_SELECT,
      },
    },
    orderBy: {
      joinedAt: 'asc' as const,
    },
  },
  messages: {
    where: { deletedAt: null },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
    include: {
      sender: {
        select: USER_SELECT,
      },
    },
  },
} satisfies Prisma.ConversationInclude;

type ConversationWithGraph = Prisma.ConversationGetPayload<{
  include: typeof CONVERSATION_INCLUDE;
}>;

type MessageWithSender = Prisma.MessageGetPayload<{
  include: { sender: { select: typeof USER_SELECT } };
}>;

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  private toMessage(msg: MessageWithSender): Message {
    return {
      id: msg.id,
      conversationId: msg.conversationId,
      senderId: msg.senderId,
      sender: msg.sender,
      body: msg.body,
      createdAt: msg.createdAt.toISOString(),
      updatedAt: msg.updatedAt.toISOString(),
      deletedAt: msg.deletedAt?.toISOString() ?? null,
    };
  }

  private async toSummary(
    conv: ConversationWithGraph,
    viewerId: string,
    onlineUserIds?: Set<string>,
  ): Promise<ConversationSummary> {
    const me = conv.participants.find((p) => p.userId === viewerId);
    const unreadCount = await this.prisma.message.count({
      where: {
        conversationId: conv.id,
        deletedAt: null,
        senderId: { not: viewerId },
        ...(me?.lastReadAt ? { createdAt: { gt: me.lastReadAt } } : {}),
      },
    });

    const lastMsg = conv.messages[0] ?? null;

    return {
      id: conv.id,
      type: conv.type,
      title: conv.type === 'TRIP' ? (conv.trip?.title ?? conv.title) : null,
      tripId: conv.tripId,
      tripDestination: conv.trip?.destination ?? null,
      participants: conv.participants.map((p) => ({
        userId: p.userId,
        name: p.user.name,
        email: p.user.email,
        image: p.user.image,
        lastReadAt: p.lastReadAt?.toISOString() ?? null,
        joinedAt: p.joinedAt.toISOString(),
        ...(onlineUserIds ? { online: onlineUserIds.has(p.userId) } : {}),
      })),
      lastMessage: lastMsg ? this.toMessage(lastMsg) : null,
      lastMessageAt: conv.lastMessageAt?.toISOString() ?? null,
      unreadCount,
      createdAt: conv.createdAt.toISOString(),
      updatedAt: conv.updatedAt.toISOString(),
    };
  }

  async assertParticipant(
    userId: string,
    conversationId: string,
  ): Promise<void> {
    const exists = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Conversation not found');
    }
    const participant = await this.prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: { conversationId, userId },
      },
      select: { userId: true },
    });
    if (!participant) {
      throw new ForbiddenException('You are not a member of this conversation');
    }
  }

  async getParticipantIds(conversationId: string): Promise<string[]> {
    const rows = await this.prisma.conversationParticipant.findMany({
      where: { conversationId },
      select: { userId: true },
    });
    return rows.map((r) => r.userId);
  }

  async listConversations(
    userId: string,
    onlineUserIds?: Set<string>,
  ): Promise<ConversationSummary[]> {
    const rows = await this.prisma.conversation.findMany({
      where: {
        participants: {
          some: { userId },
        },
      },
      include: CONVERSATION_INCLUDE,
      orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
    });

    return Promise.all(
      rows.map((conv) => this.toSummary(conv, userId, onlineUserIds)),
    );
  }

  async getConversation(
    userId: string,
    conversationId: string,
    onlineUserIds?: Set<string>,
  ): Promise<ConversationSummary> {
    await this.assertParticipant(userId, conversationId);
    const conv = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: CONVERSATION_INCLUDE,
    });
    return this.toSummary(conv, userId, onlineUserIds);
  }

  async getOrCreateDirectConversation(
    userId: string,
    targetUserId: string,
    onlineUserIds?: Set<string>,
  ): Promise<ConversationSummary> {
    if (userId === targetUserId) {
      throw new BadRequestException('Cannot start a chat with yourself');
    }

    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true },
    });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const directKey = [userId, targetUserId].sort().join(':');

    const conv = await this.prisma.conversation.upsert({
      where: { directKey },
      update: {},
      create: {
        type: 'DIRECT',
        directKey,
        participants: {
          create: [{ userId }, { userId: targetUserId }],
        },
      },
      include: CONVERSATION_INCLUDE,
    });

    return this.toSummary(conv, userId, onlineUserIds);
  }

  async getOrCreateTripConversation(
    userId: string,
    tripId: string,
    onlineUserIds?: Set<string>,
  ): Promise<ConversationSummary> {
    const trip = await this.prisma.trip.findUnique({
      where: { id: tripId },
      select: {
        id: true,
        title: true,
        ownerId: true,
        collaborators: { select: { userId: true } },
      },
    });
    if (!trip) {
      throw new NotFoundException('Trip not found');
    }

    const memberIds = Array.from(
      new Set([trip.ownerId, ...trip.collaborators.map((c) => c.userId)]),
    );
    if (!memberIds.includes(userId)) {
      throw new ForbiddenException(
        'Only the trip owner and collaborators can access the trip chat',
      );
    }

    const conv = await this.prisma.conversation.upsert({
      where: { tripId },
      update: { title: trip.title },
      create: {
        type: 'TRIP',
        title: trip.title,
        tripId: trip.id,
      },
      select: { id: true },
    });

    // Keep owner & collaborator memberships synced into the trip conversation
    await Promise.all(
      memberIds.map((memberId) =>
        this.prisma.conversationParticipant.upsert({
          where: {
            conversationId_userId: {
              conversationId: conv.id,
              userId: memberId,
            },
          },
          update: {},
          create: {
            conversationId: conv.id,
            userId: memberId,
          },
        }),
      ),
    );

    const hydrated = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conv.id },
      include: CONVERSATION_INCLUDE,
    });

    return this.toSummary(hydrated, userId, onlineUserIds);
  }

  async listMessages(
    userId: string,
    conversationId: string,
    query: MessagesQuery,
  ): Promise<PaginatedMessages> {
    await this.assertParticipant(userId, conversationId);

    const where: Prisma.MessageWhereInput = {
      conversationId,
      deletedAt: null,
    };

    if (query.before) {
      const cursorDate = new Date(query.before);
      if (!Number.isNaN(cursorDate.getTime())) {
        where.createdAt = { lt: cursorDate };
      }
    }

    const rows = await this.prisma.message.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: query.limit + 1,
      include: { sender: { select: USER_SELECT } },
    });

    const hasMore = rows.length > query.limit;
    const slice = hasMore ? rows.slice(0, query.limit) : rows;
    // Reverse to chronological ascending order for display
    const items = slice.reverse().map((m) => this.toMessage(m));
    const oldest = items[0];

    return {
      items,
      hasMore,
      nextCursor: hasMore && oldest ? oldest.createdAt : null,
    };
  }

  async sendMessage(
    userId: string,
    conversationId: string,
    body: string,
  ): Promise<Message> {
    await this.assertParticipant(userId, conversationId);

    const trimmed = body.trim();
    if (!trimmed) {
      throw new BadRequestException('Message cannot be empty');
    }

    const now = new Date();
    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          conversationId,
          senderId: userId,
          body: trimmed,
        },
        include: {
          sender: { select: USER_SELECT },
        },
      }),
      this.prisma.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now },
      }),
      this.prisma.conversationParticipant.update({
        where: {
          conversationId_userId: { conversationId, userId },
        },
        data: { lastReadAt: now },
      }),
    ]);

    return this.toMessage(message);
  }

  async markAsRead(
    userId: string,
    conversationId: string,
    upToCreatedAt?: string,
  ): Promise<ReadReceiptPayload> {
    await this.assertParticipant(userId, conversationId);

    const parsed = upToCreatedAt ? new Date(upToCreatedAt) : null;
    const lastReadAt =
      parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date();

    await this.prisma.conversationParticipant.update({
      where: {
        conversationId_userId: { conversationId, userId },
      },
      data: { lastReadAt },
    });

    return {
      conversationId,
      userId,
      lastReadAt: lastReadAt.toISOString(),
    };
  }

  async getTotalUnreadCount(userId: string): Promise<number> {
    const participations = await this.prisma.conversationParticipant.findMany({
      where: { userId },
      select: { conversationId: true, lastReadAt: true },
    });
    if (participations.length === 0) return 0;

    const counts = await Promise.all(
      participations.map((p) =>
        this.prisma.message.count({
          where: {
            conversationId: p.conversationId,
            deletedAt: null,
            senderId: { not: userId },
            ...(p.lastReadAt ? { createdAt: { gt: p.lastReadAt } } : {}),
          },
        }),
      ),
    );
    return counts.reduce((sum, n) => sum + n, 0);
  }

  async searchUsers(currentUserId: string, query: string): Promise<ChatUser[]> {
    const q = query.trim();
    const users = await this.prisma.user.findMany({
      where: {
        id: { not: currentUserId },
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: 'insensitive' } },
                { email: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: USER_SELECT,
      take: 20,
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
    });

    return users;
  }
}
