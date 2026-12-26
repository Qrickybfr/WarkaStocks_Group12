import { Prisma } from '@prisma/client';
import type { RequestContext } from './context';
import { prisma } from './db';
import { AppError, ERROR_CODES } from './errors';

const PENDING_SENTINEL = { __idempotencyPending: true } as const;

function isPendingSentinel(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__idempotencyPending' in value &&
    (value as Record<string, unknown>).__idempotencyPending === true
  );
}

export async function runIdempotent<T>(
  ctx: RequestContext,
  key: string | undefined,
  endpoint: string,
  fn: (tx?: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (!key) {
    return fn();
  }

  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Business context is required');
  }

  const businessId = ctx.businessId;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.idempotencyKey.findUnique({
      where: {
        businessId_key_endpoint: {
          businessId,
          key,
          endpoint,
        },
      },
      select: { responseBody: true },
    });

    if (existing) {
      if (isPendingSentinel(existing.responseBody)) {
        throw new AppError(
          ERROR_CODES.IDEMPOTENCY_CONFLICT,
          409,
          'Idempotency key request is still in progress'
        );
      }
      return existing.responseBody as T;
    }

    const reserved = await tx.$queryRaw<Array<{ id: string }>>`
      INSERT INTO "IdempotencyKey" ("id", "key", "businessId", "userId", "endpoint", "responseBody", "createdAt")
      VALUES (gen_random_uuid()::text, ${key}, ${businessId}, ${ctx.userId}, ${endpoint}, ${JSON.stringify(PENDING_SENTINEL)}::jsonb, NOW())
      ON CONFLICT ("businessId", "key", "endpoint") DO NOTHING
      RETURNING "id"
    `;

    if (reserved.length === 0) {
      const winner = await tx.idempotencyKey.findUnique({
        where: {
          businessId_key_endpoint: {
            businessId,
            key,
            endpoint,
          },
        },
        select: { responseBody: true },
      });

      if (!winner || isPendingSentinel(winner.responseBody)) {
        throw new AppError(
          ERROR_CODES.IDEMPOTENCY_CONFLICT,
          409,
          'Idempotency key conflict'
        );
      }
      return winner.responseBody as T;
    }

    const result = await fn(tx);

    await tx.idempotencyKey.update({
      where: { id: reserved[0].id },
      data: { responseBody: result as Prisma.InputJsonValue },
    });

    return result;
  });
}

export const withIdempotency = runIdempotent;
