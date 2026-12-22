import { Prisma } from '@prisma/client';
import type { RequestContext } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import {
  ACTIVE_PRODUCTS_ONLY,
  REVENUE_STATUSES,
  buildDateRangeFilter,
} from '../reports/schema';
import type {
  DashboardSummary,
  OwnerDashboardSummary,
  StockOnlyDashboardSummary,
} from './contract';
import type { DashboardQuery } from './schema';

interface StockAggRow {
  stockUnits: bigint;
  stockValue: string;
  lowStockCount: bigint;
}

/**
 * Returns dashboard summary figures for the signed-in user's business.
 *
 * - **Inputs:** `ctx` (authenticated tenant context), `query` (`from`/`to` as
 *   `YYYY-MM-DD` Addis Ababa days or ISO 8601 datetimes with offset).
 * - **Output:** `StockOnlyDashboardSummary` for `STOREKEEPER` (sales keys
 *   omitted); `OwnerDashboardSummary` for `BUSINESS_ADMIN`.
 *   All order-based figures (`totalSales`, `completedOrders`, `pendingOrders`)
 *   use the same date range (no `from`/`to` means all time). Stock figures are
 *   always the current snapshot. Low stock is computed per product total across
 *   all locations (products with no stock rows count as quantity 0), filtered
 *   by `ACTIVE_PRODUCTS_ONLY`.
 * - **Roles:** `BUSINESS_ADMIN`, `STOREKEEPER` (enforced via `reports:stock`).
 * - **Errors:** `403 FORBIDDEN` when `ctx.businessId` is missing.
 */
export async function getSummary(
  ctx: RequestContext,
  query: DashboardQuery
): Promise<DashboardSummary> {
  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Tenant business context is required');
  }

  const businessId = ctx.businessId;
  const locationId = query.locationId;

  if (locationId) {
    const loc = await prisma.location.findFirst({
      where: { id: locationId, businessId },
      select: { id: true },
    });
    if (!loc) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
    }
  }

  // FRONTEND: Stock figures are always the current snapshot (not filtered by from/to)
  // and exclude inactive products when ACTIVE_PRODUCTS_ONLY is true.
  // Low stock is per PRODUCT total across all locations (0 stock rows => qty 0).
  const stockRows = await prisma.$queryRaw<StockAggRow[]>`
    SELECT
      COALESCE(SUM(t.total_qty), 0)::bigint AS "stockUnits",
      COALESCE(SUM(t.total_qty * t."costPrice"), 0)::numeric(20, 2)::text AS "stockValue",
      COUNT(*) FILTER (WHERE t.total_qty <= t."reorderPoint")::bigint AS "lowStockCount"
    FROM (
      SELECT
        p.id,
        p."costPrice",
        p."reorderPoint",
        COALESCE(SUM(sl.quantity), 0) AS total_qty
      FROM "Product" p
      LEFT JOIN "StockLevel" sl
        ON sl."productId" = p.id
        AND sl."businessId" = ${businessId}
        ${locationId ? Prisma.sql`AND sl."locationId" = ${locationId}` : Prisma.empty}
      WHERE p."businessId" = ${businessId}
        AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
      GROUP BY p.id, p."costPrice", p."reorderPoint"
    ) t
  `;

  const row = stockRows[0];
  // FRONTEND: Money values are exact two-decimal strings (e.g. "10202.00") — display only, never parseFloat for sums.
  const stock: StockOnlyDashboardSummary = {
    stockUnits: row ? Number(row.stockUnits) : 0,
    stockValue: row ? row.stockValue : '0.00',
    lowStockCount: row ? Number(row.lowStockCount) : 0,
  };

  // FRONTEND: Storekeeper receives a stripped object with sales/order keys completely absent.
  // Use `isOwnerSummary(data)` from `./contract` to narrow the response type safely.
  if (ctx.role === 'STOREKEEPER') {
    return stock;
  }

  // FRONTEND: Date-only `from`/`to` mean Addis Ababa (UTC+3) days; omitting them returns all-time order figures.
  const createdAtFilter = buildDateRangeFilter(query.from, query.to);
  const dateWhere = createdAtFilter ? { createdAt: createdAtFilter } : {};

  const [
    revenueAgg,
    pendingOrders,
    totalProducts,
    attentionRows,
    recentOrderRows,
    throughputRows,
    branchRows,
  ] = await Promise.all([
    prisma.salesOrder.aggregate({
      where: {
        businessId,
        status: { in: [...REVENUE_STATUSES] },
        ...dateWhere,
      },
      _sum: { total: true },
      _count: { _all: true },
    }),
    prisma.salesOrder.count({
      where: {
        businessId,
        status: 'PENDING',
        ...dateWhere,
      },
    }),
    prisma.product.count({
      where: {
        businessId,
        ...(ACTIVE_PRODUCTS_ONLY ? { active: true } : {}),
      },
    }),
    prisma.$queryRaw<Array<{ id: string; name: string; sku: string; left: number }>>`
      SELECT
        p.id,
        p.name,
        p.sku,
        COALESCE(SUM(sl.quantity), 0)::int AS "left"
      FROM "Product" p
      LEFT JOIN "StockLevel" sl
        ON sl."productId" = p.id
        AND sl."businessId" = ${businessId}
        ${locationId ? Prisma.sql`AND sl."locationId" = ${locationId}` : Prisma.empty}
      WHERE p."businessId" = ${businessId}
        AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
      GROUP BY p.id, p.name, p.sku, p."reorderPoint"
      HAVING COALESCE(SUM(sl.quantity), 0) <= p."reorderPoint"
      ORDER BY "left" ASC, p.name ASC
      LIMIT 5
    `,
    prisma.salesOrder.findMany({
      where: { businessId, ...dateWhere },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 5,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        total: true,
        createdAt: true,
        customer: { select: { name: true } },
      },
    }),
    prisma.$queryRaw<Array<{ day: string; inbound: number; outbound: number }>>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', sm."createdAt" AT TIME ZONE 'Africa/Addis_Ababa'), 'YYYY-MM-DD') AS "day",
        COALESCE(SUM(sm.amount) FILTER (WHERE sm.amount > 0), 0)::int AS "inbound",
        COALESCE(SUM(ABS(sm.amount)) FILTER (WHERE sm.amount < 0), 0)::int AS "outbound"
      FROM "StockMovement" sm
      WHERE sm."businessId" = ${businessId}
        AND sm."createdAt" >= NOW() - INTERVAL '7 days'
        ${locationId ? Prisma.sql`AND sm."locationId" = ${locationId}` : Prisma.empty}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<
      Array<{ locationId: string; name: string; stockUnits: number; stockValue: string }>
    >`
      SELECT
        l.id AS "locationId",
        l.name,
        COALESCE(SUM(sl.quantity), 0)::int AS "stockUnits",
        COALESCE(SUM(sl.quantity * p."costPrice"), 0)::numeric(20, 2)::text AS "stockValue"
      FROM "Location" l
      LEFT JOIN "StockLevel" sl
        ON sl."locationId" = l.id AND sl."businessId" = ${businessId}
      LEFT JOIN "Product" p
        ON p.id = sl."productId" AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
      WHERE l."businessId" = ${businessId} AND l.active = true
      GROUP BY l.id, l.name
      ORDER BY l.name ASC
    `,
  ]);

  const ownerSummary: OwnerDashboardSummary = {
    totalSales: revenueAgg._sum.total ? revenueAgg._sum.total.toFixed(2) : '0.00',
    completedOrders: revenueAgg._count._all,
    pendingOrders,
    totalProducts,
    ...stock,
    attentionItems: attentionRows.map((r) => ({
      id: r.id,
      name: r.name,
      sku: r.sku,
      left: Number(r.left),
    })),
    recentOrders: recentOrderRows.map((o) => ({
      id: o.id,
      orderNo: o.orderNumber,
      customer: o.customer?.name ?? 'Walk-in',
      status: o.status,
      amount: o.total.toFixed(2),
      createdAt: o.createdAt.toISOString(),
    })),
    throughput: throughputRows.map((t) => ({
      day: t.day,
      inbound: Number(t.inbound),
      outbound: Number(t.outbound),
    })),
    byBranch: branchRows.map((b) => ({
      locationId: b.locationId,
      name: b.name,
      stockUnits: Number(b.stockUnits),
      stockValue: b.stockValue,
    })),
  };

  return ownerSummary;
}
