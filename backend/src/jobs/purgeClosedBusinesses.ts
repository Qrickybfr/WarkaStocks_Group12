import type { Prisma } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../shared/db';
import { deleteHistory } from '../shared/history';
import { logger } from '../shared/http/logger';

const DAY_MS = 86_400_000;
const PURGE_TIMEOUT_MS = 5 * 60_000;

/** When the data of a business closed at this time may be deleted. */
export function deletionDate(closedAt: Date): Date {
  return new Date(closedAt.getTime() + env.CLOSED_BUSINESS_RETENTION_DAYS * DAY_MS);
}

/** Deletes everything about one closed business. Returns false if it is no longer due. */
async function purgeBusiness(businessId: string, closedBefore: Date): Promise<boolean> {
  return deleteHistory(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('statement_timeout', ${String(PURGE_TIMEOUT_MS)}, true)`;
      // Locks the row, so that reactivating at this moment either wins or waits.
      const [due] = await tx.$queryRaw<Array<{ closedAt: Date; closedBy: string }>>`
        SELECT "closedAt", "closedBy" FROM "Business"
        WHERE "id" = ${businessId} AND "status" = 'SUSPENDED'
          AND "closedAt" <= ${closedBefore} AND "closedBy" IS NOT NULL
        FOR UPDATE
      `;
      if (!due) return false;

      const where = { businessId };
      const users = await tx.user.findMany({ where, select: { id: true, email: true } });
      const application = await tx.businessApplication.findUnique({
        where,
        select: { workEmail: true },
      });
      const emails = [...users.map((u) => u.email), ...(application ? [application.workEmail] : [])];

      // Help messages are linked to a business only by the e-mail address.
      await tx.chatThread.deleteMany({
        where: { OR: emails.map((e) => ({ ownerEmail: { equals: e, mode: 'insensitive' as const } })) },
      });
      await tx.stockImport.deleteMany({ where });
      await tx.restockDismissal.deleteMany({ where });
      await tx.restockRun.deleteMany({ where });
      await tx.passwordResetRequest.deleteMany({ where });
      await tx.idempotencyKey.deleteMany({ where });
      await tx.counter.deleteMany({ where });
      await tx.businessSetting.deleteMany({ where });
      await tx.purchaseOrderItem.deleteMany({ where });
      await tx.purchaseOrder.deleteMany({ where });
      await tx.supplier.deleteMany({ where });
      await tx.salesOrderItem.deleteMany({ where });
      await tx.salesOrder.deleteMany({ where });
      await tx.customer.deleteMany({ where });
      await tx.stockMovement.deleteMany({ where });
      await tx.stockLevel.deleteMany({ where });
      await tx.product.deleteMany({ where });
      await tx.category.deleteMany({ where });
      await tx.auditLog.deleteMany({
        where: { OR: [where, { userId: { in: users.map((u) => u.id) } }] },
      });
      await tx.businessApplication.deleteMany({ where });
      await tx.user.deleteMany({ where });
      await tx.location.deleteMany({ where });
      // Fails, and undoes all of the above, if a table was forgotten.
      await tx.business.delete({ where: { id: businessId } });

      // Proof of the deletion, without any name or contact detail.
      const metadata: Prisma.InputJsonObject = { closedAt: due.closedAt.toISOString() };
      await tx.auditLog.create({
        data: {
          userId: due.closedBy,
          action: 'DELETE_BUSINESS_DATA',
          entity: 'Business',
          entityId: businessId,
          metadata,
        },
      });
      return true;
    },
    { timeout: PURGE_TIMEOUT_MS }
  );
}

/** Deletes every business whose account was closed long enough ago. Safe to repeat. */
export async function purgeClosedBusinesses(
  now: Date = new Date(),
  signal?: AbortSignal
): Promise<{ deleted: number; failed: number }> {
  const closedBefore = new Date(now.getTime() - env.CLOSED_BUSINESS_RETENTION_DAYS * DAY_MS);
  const due = await prisma.business.findMany({
    where: { status: 'SUSPENDED', closedAt: { lte: closedBefore } },
    orderBy: { closedAt: 'asc' },
    select: { id: true },
  });

  const result = { deleted: 0, failed: 0 };
  for (const { id } of due) {
    if (signal?.aborted) break;
    try {
      if (await purgeBusiness(id, closedBefore)) {
        result.deleted += 1;
        logger.info({ businessId: id }, 'Deleted the data of a closed business');
      }
    } catch (err) {
      result.failed += 1;
      logger.error({ err, businessId: id }, 'Could not delete the data of a closed business');
    }
  }
  return result;
}
