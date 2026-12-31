import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import type { RequestContext } from './context';
import { prisma } from './db';
import { AppError, ERROR_CODES } from './errors';

const PENDING_SENTINEL = { __idempotencyPending: true } as const;
const DEFAULT_TX_OPTIONS = {
  maxWait: 5_000,
  timeout: 10_000,
};

const inFlightRequests = new Map<string, Promise<unknown>>();

function isPendingSentinel(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    '__idempotencyPending' in value &&
    (value as Record<string, unknown>).__idempotencyPending === true
  );
}

function isTimeoutError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2028') {
    return true;
  }
  const pgCode =
    typeof err === 'object' && err !== null && 'code' in err
      ? (err as { code?: unknown }).code
      : undefined;
  return pgCode === '57014';
}

export interface RunIdempotentOptions {
  maxWait?: number;
  timeout?: number;
  /**
   * The request body. When given, reusing a key with a different body is
   * rejected instead of returning the earlier, unrelated result.
   */
  requestBody?: unknown;
}

function hashRequest(body: unknown): string | null {
  if (body === undefined) return null;
  return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

function assertSameRequest(storedHash: string | null | undefined, hash: string | null): void {
  if (storedHash && hash && storedHash !== hash) {
    throw new AppError(
      ERROR_CODES.IDEMPOTENCY_CONFLICT,
      409,
      'This Idempotency-Key was already used for a different request'
    );
  }
}

export async function runIdempotent<T>(
  ctx: RequestContext,
  key: string | undefined,
  endpoint: string,
  fn: (tx?: Prisma.TransactionClient) => Promise<T>,
  txOptions?: RunIdempotentOptions
): Promise<T> {
  if (!key) {
    return fn();
  }

  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Business context is required');
  }

  const businessId = ctx.businessId;
  const requestHash = hashRequest(txOptions?.requestBody);
  const flightKey = `${businessId}\0${endpoint}\0${key}\0${requestHash ?? ''}`;

  const existingFlight = inFlightRequests.get(flightKey);
  if (existingFlight) {
    return existingFlight as Promise<T>;
  }

  const promise = (async () => {
    try {
      return await prisma.$transaction(
        async (tx) => {
          const existing = await tx.idempotencyKey.findUnique({
            where: {
              businessId_key_endpoint: {
                businessId,
                key,
                endpoint,
              },
            },
            select: { responseBody: true, requestHash: true },
          });

          if (existing) {
            assertSameRequest(existing.requestHash, requestHash);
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
            INSERT INTO "IdempotencyKey" ("id", "key", "businessId", "userId", "endpoint", "requestHash", "responseBody", "createdAt")
            VALUES (gen_random_uuid()::text, ${key}, ${businessId}, ${ctx.userId}, ${endpoint}, ${requestHash}, ${JSON.stringify(PENDING_SENTINEL)}::jsonb, NOW())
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
              select: { responseBody: true, requestHash: true },
            });

            assertSameRequest(winner?.requestHash, requestHash);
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
        },
        {
          maxWait: txOptions?.maxWait ?? DEFAULT_TX_OPTIONS.maxWait,
          timeout: txOptions?.timeout ?? DEFAULT_TX_OPTIONS.timeout,
        }
      );
    } catch (err) {
      if (isTimeoutError(err)) {
        throw new AppError(
          ERROR_CODES.REQUEST_TIMEOUT,
          504,
          'The operation timed out and was rolled back. Please retry.'
        );
      }
      throw err;
    } finally {
      inFlightRequests.delete(flightKey);
    }
  })();

  inFlightRequests.set(flightKey, promise);
  return promise;
}

export const withIdempotency = runIdempotent;
