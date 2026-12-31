import type { Prisma } from '@prisma/client';
import type { RequestContext } from './context';
import { prisma } from './db';

export async function writeAudit(
  ctx: RequestContext,
  action: string,
  entity: string,
  entityId: string,
  tx?: Prisma.TransactionClient,
  /** What changed, e.g. old and new values. Never put passwords or tokens here. */
  metadata?: Prisma.InputJsonObject
): Promise<void> {
  const client = tx ?? prisma;

  await client.auditLog.create({
    data: {
      businessId: ctx.businessId,
      userId: ctx.userId,
      action,
      entity,
      entityId,
      ...(metadata ? { metadata } : {}),
    },
  });
}

