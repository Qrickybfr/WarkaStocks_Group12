import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { ChatSender } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { Ctx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type {
  AdminChatThreadDetailDTO,
  AdminChatThreadSummaryDTO,
  ChatMessageDTO,
  CreateThreadInput,
  PostMessageInput,
} from './schema';

const MAX_MESSAGES_PER_THREAD = 200;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function tokensMatch(rawToken: string | undefined, storedHash: string): boolean {
  if (!rawToken) return false;
  const candidate = Buffer.from(hashToken(rawToken), 'hex');
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

function toMessageDTO(msg: {
  id: string;
  sender: ChatSender;
  text: string;
  createdAt: Date;
}): ChatMessageDTO {
  return {
    id: msg.id,
    sender: msg.sender === 'ADMIN' ? 'admin' : 'owner',
    text: msg.text,
    createdAt: msg.createdAt.toISOString(),
  };
}

export async function createThread(
  input: CreateThreadInput
): Promise<{ threadId: string; token: string }> {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);

  const thread = await prisma.$transaction(async (tx) => {
    const created = await tx.chatThread.create({
      data: {
        businessName: input.businessName,
        ownerName: input.ownerName,
        ownerEmail: input.ownerEmail,
        tokenHash,
        messages: {
          create: {
            sender: 'OWNER',
            text: input.text,
          },
        },
      },
      select: { id: true },
    });
    return created;
  });

  return { threadId: thread.id, token };
}

export async function postOwnerMessage(
  threadId: string,
  rawToken: string | undefined,
  input: PostMessageInput
): Promise<ChatMessageDTO> {
  const thread = await prisma.chatThread.findUnique({
    where: { id: threadId },
    select: { id: true, tokenHash: true },
  });

  if (!thread || !tokensMatch(rawToken, thread.tokenHash)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Chat thread not found');
  }

  return prisma.$transaction(async (tx) => {
    const count = await tx.chatMessage.count({ where: { threadId } });
    if (count >= MAX_MESSAGES_PER_THREAD) {
      throw new AppError(
        ERROR_CODES.VALIDATION_FAILED,
        400,
        'Thread has reached the maximum message limit'
      );
    }

    const msg = await tx.chatMessage.create({
      data: {
        threadId,
        sender: 'OWNER',
        text: input.text,
      },
      select: { id: true, sender: true, text: true, createdAt: true },
    });

    await tx.chatThread.update({
      where: { id: threadId },
      data: { lastMessageAt: msg.createdAt },
    });

    return toMessageDTO(msg);
  });
}

export async function pollMessages(
  threadId: string,
  rawToken: string | undefined,
  after?: string
): Promise<{ messages: ChatMessageDTO[] }> {
  const thread = await withDbReadRetry(() =>
    prisma.chatThread.findUnique({
      where: { id: threadId },
      select: { id: true, tokenHash: true },
    })
  );

  if (!thread || !tokensMatch(rawToken, thread.tokenHash)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Chat thread not found');
  }

  const messages = await withDbReadRetry(() =>
    prisma.chatMessage.findMany({
      where: {
        threadId,
        ...(after ? { createdAt: { gt: new Date(after) } } : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, sender: true, text: true, createdAt: true },
    })
  );

  return { messages: messages.map(toMessageDTO) };
}

export async function listAdminThreads(_ctx: Ctx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const [threads, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.chatThread.findMany({
        orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: {
          id: true,
          businessName: true,
          ownerName: true,
          ownerEmail: true,
          createdAt: true,
          lastMessageAt: true,
          messages: {
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: 1,
            select: { id: true, sender: true, text: true, createdAt: true },
          },
        },
      }),
      prisma.chatThread.count(),
    ])
  );

  const items: AdminChatThreadSummaryDTO[] = threads.map((t) => ({
    id: t.id,
    businessName: t.businessName,
    ownerName: t.ownerName,
    ownerEmail: t.ownerEmail,
    createdAt: t.createdAt.toISOString(),
    lastMessageAt: t.lastMessageAt.toISOString(),
    lastMessage: t.messages[0] ? toMessageDTO(t.messages[0]) : null,
  }));

  return paginatedResponse(items, page, pageSize, total);
}

export async function getAdminThread(
  _ctx: Ctx,
  threadId: string
): Promise<AdminChatThreadDetailDTO> {
  const thread = await withDbReadRetry(() =>
    prisma.chatThread.findUnique({
      where: { id: threadId },
      select: {
        id: true,
        businessName: true,
        ownerName: true,
        ownerEmail: true,
        createdAt: true,
        lastMessageAt: true,
        messages: {
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true, sender: true, text: true, createdAt: true },
        },
      },
    })
  );

  if (!thread) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Chat thread not found');
  }

  return {
    id: thread.id,
    businessName: thread.businessName,
    ownerName: thread.ownerName,
    ownerEmail: thread.ownerEmail,
    createdAt: thread.createdAt.toISOString(),
    lastMessageAt: thread.lastMessageAt.toISOString(),
    messages: thread.messages.map(toMessageDTO),
  };
}

export async function postAdminReply(
  ctx: Ctx,
  threadId: string,
  input: PostMessageInput
): Promise<ChatMessageDTO> {
  const thread = await prisma.chatThread.findUnique({
    where: { id: threadId },
    select: { id: true },
  });

  if (!thread) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Chat thread not found');
  }

  return prisma.$transaction(async (tx) => {
    const count = await tx.chatMessage.count({ where: { threadId } });
    if (count >= MAX_MESSAGES_PER_THREAD) {
      throw new AppError(
        ERROR_CODES.VALIDATION_FAILED,
        400,
        'Thread has reached the maximum message limit'
      );
    }

    const msg = await tx.chatMessage.create({
      data: {
        threadId,
        sender: 'ADMIN',
        text: input.text,
      },
      select: { id: true, sender: true, text: true, createdAt: true },
    });

    await tx.chatThread.update({
      where: { id: threadId },
      data: { lastMessageAt: msg.createdAt },
    });

    await writeAudit(ctx, 'ADMIN_CHAT_REPLY', 'ChatThread', threadId, tx);

    return toMessageDTO(msg);
  });
}

