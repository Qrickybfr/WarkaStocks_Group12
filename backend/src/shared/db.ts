import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { env } from '../config/env';
import { logger } from './http/logger';

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.PG_POOL_MAX,
  idleTimeoutMillis: env.PG_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: env.PG_CONNECTION_TIMEOUT_MS,
  statement_timeout: env.PG_STATEMENT_TIMEOUT_MS,
  keepAlive: true,
});

// Neon and serverless Postgres proxies can terminate idle connections unexpectedly.
// Attaching an error handler prevents unhandled 'error' events from crashing Node.
pool.on('error', (err) => {
  logger.warn(
    { errName: err.name, code: (err as { code?: string }).code },
    'Idle PostgreSQL client error (pool will recycle connection)'
  );
});

const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter });

const TRANSIENT_PG_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'EPIPE',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08000', // connection_exception
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  '08001', // sqlclient_unable_to_establish_sqlconnection
]);

const TRANSIENT_MESSAGE_PATTERNS = [
  /connection terminated unexpectedly/i,
  /connection closed/i,
  /socket hang up/i,
  /server closed the connection unexpectedly/i,
  /terminating connection due to administrator command/i,
];

export function isTransientDbConnectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; cause?: unknown; message?: unknown };
  const code = typeof record.code === 'string' ? record.code : undefined;
  if (code && TRANSIENT_PG_CODES.has(code)) return true;

  const message = typeof record.message === 'string' ? record.message : '';
  if (TRANSIENT_MESSAGE_PATTERNS.some((re) => re.test(message))) return true;

  if (record.cause && record.cause !== err) {
    return isTransientDbConnectionError(record.cause);
  }
  return false;
}

/**
 * Performs ONE safe retry for idempotent READ-ONLY database queries when a
 * serverless PostgreSQL (e.g. Neon) connection drops mid-flight.
 * NEVER wrap mutating writes with this helper.
 */
export async function withDbReadRetry<T>(
  operation: () => Promise<T>,
  delayMs = 150
): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (!isTransientDbConnectionError(err)) {
      throw err;
    }
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    return operation();
  }
}
