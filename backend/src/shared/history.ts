import type { Prisma } from '@prisma/client';
import { prisma } from './db';

/**
 * The database refuses to change or delete audit logs and stock movements. Test
 * clean-up and deleting a closed business go through here to do it anyway, for
 * one transaction only. Never call it for anything else.
 */
export async function deleteHistory<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { timeout?: number }
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('warka.allow_history_change', 'on', true)`;
    return fn(tx);
  }, options);
}
