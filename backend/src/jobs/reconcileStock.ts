import { prisma } from '../shared/db';
import { logger } from '../shared/http/logger';

export interface StockMismatch {
  businessId: string;
  productId: string;
  locationId: string;
  quantity: number;
  movements: number;
}

/**
 * Compares every stock quantity with the sum of its movements. They must always
 * be equal. Differences are only reported: a person has to find the cause.
 */
export async function reconcileStock(): Promise<StockMismatch[]> {
  const mismatches = await prisma.$queryRaw<StockMismatch[]>`
    SELECT COALESCE(l."businessId", m."businessId") AS "businessId",
           COALESCE(l."productId", m."productId") AS "productId",
           COALESCE(l."locationId", m."locationId") AS "locationId",
           COALESCE(l."quantity", 0)::int AS "quantity",
           COALESCE(m."total", 0)::int AS "movements"
    FROM "StockLevel" l
    FULL OUTER JOIN (
      SELECT "businessId", "productId", "locationId", SUM("amount") AS "total"
      FROM "StockMovement"
      GROUP BY 1, 2, 3
    ) m ON m."productId" = l."productId" AND m."locationId" = l."locationId"
    WHERE COALESCE(l."quantity", 0) <> COALESCE(m."total", 0)
    ORDER BY 1, 2, 3
  `;
  for (const mismatch of mismatches.slice(0, 50)) {
    logger.error(mismatch, 'Stock quantity does not match its movements');
  }
  return mismatches;
}
