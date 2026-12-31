import type { Prisma } from '@prisma/client';
import { prisma } from './db';

/**
 * The database refuses to change or delete audit logs and stock movements. Test
 * clean-up goes through here to do it anyway, for one transaction only. Never
 * call it from application code.
 */
export async function deleteHistory<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('warka.allow_history_change', 'on', true)`;
    return fn(tx);
  });
}
