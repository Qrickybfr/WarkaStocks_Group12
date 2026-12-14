import { Prisma } from '@prisma/client';
import type { RequestContext } from './context';
import { prisma } from './db';
import { AppError, ERROR_CODES } from './errors';

export async function withIdempotency<T>(
  ctx: RequestContext,
  key: string | undefined,
  endpoint: string,
  handler: () => Promise<T>
): Promise<T> {
  if (!key) {
    return handler();
  }

  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Business context is required');
  }

  const existing = await prisma.idempotencyKey.findUnique({
    where: {
      businessId_key_endpoint: {
        businessId: ctx.businessId,
        key,
        endpoint,
      },
    },
  });

  if (existing) {
    return existing.responseBody as T;
  }

  const result = await handler();

  try {
    await prisma.idempotencyKey.create({
      data: {
        key,
        businessId: ctx.businessId,
        userId: ctx.userId,
        endpoint,
        responseBody: result as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(
        ERROR_CODES.IDEMPOTENCY_CONFLICT,
        409,
        'Idempotency key conflict'
      );
    }
    throw err;
  }

  return result;
}

