import type { Prisma } from '@prisma/client';

/**
 * Atomically increments and returns the next formatted business number
 * (e.g. "SO-000123") within the given transaction.
 *
 * IMPORTANT: Callers MUST call nextNumber as the LAST write before the
 * transaction commits. The INSERT ... ON CONFLICT DO UPDATE statement acquires
 * a row-level lock on the ("businessId", "name") Counter row until commit, so
 * calling it early in a transaction forces all concurrent orders or purchase
 * orders for the same business to wait for each other.
 */
export async function nextNumber(
  tx: Prisma.TransactionClient,
  businessId: string,
  name: string,
  prefix: string,
  pad = 6
): Promise<string> {
  const rows = await tx.$queryRaw<Array<{ value: number }>>`
    INSERT INTO "Counter" ("id", "businessId", "name", "value")
    VALUES (gen_random_uuid()::text, ${businessId}, ${name}, 1)
    ON CONFLICT ("businessId", "name")
    DO UPDATE SET "value" = "Counter"."value" + 1
    RETURNING "value"
  `;

  const value = rows[0]?.value;
  if (typeof value !== 'number') {
    throw new Error(`Failed to increment counter "${name}" for business "${businessId}"`);
  }

  return `${prefix}-${String(value).padStart(pad, '0')}`;
}

