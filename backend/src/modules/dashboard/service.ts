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
  const stock: StockOnlyDashboardSummary = {
    stockUnits: row ? Number(row.stockUnits) : 0,
    stockValue: row ? row.stockValue : '0.00',
    lowStockCount: row ? Number(row.lowStockCount) : 0,
  };

  if (ctx.role === 'STOREKEEPER') {
    return stock;
  }

  const createdAtFilter = buildDateRangeFilter(query.from, query.to);
  const dateWhere = createdAtFilter ? { createdAt: createdAtFilter } : {};

  let locationOrderNumbers: string[] | undefined;
  if (locationId) {
    const movs = await prisma.stockMovement.findMany({
      where: { businessId, locationId, type: 'SALE' },
      distinct: ['reason'],
      select: { reason: true },
    });
    const orderNumbers = new Set<string>();
    for (const m of movs) {
      if (typeof m.reason !== 'string' || m.reason.length === 0) continue;
      orderNumbers.add(m.reason.startsWith('Order ') ? m.reason.slice('Order '.length) : m.reason);
    }
    locationOrderNumbers = Array.from(orderNumbers);
  }
  const locationWhere =
    locationOrderNumbers !== undefined ? { orderNumber: { in: locationOrderNumbers } } : {};

  const fromCondition = createdAtFilter?.gte
    ? Prisma.sql`AND so."createdAt" >= ${createdAtFilter.gte}`
    : Prisma.empty;
  const toCondition = createdAtFilter?.lt
    ? Prisma.sql`AND so."createdAt" < ${createdAtFilter.lt}`
    : createdAtFilter?.lte
      ? Prisma.sql`AND so."createdAt" <= ${createdAtFilter.lte}`
      : Prisma.empty;

  const [
    business,
    revenueAgg,
    pendingOrders,
    totalProducts,
    attentionRows,
    recentOrderRows,
    throughputRows,
    categoryRows,
    branchRows,
  ] = await Promise.all([
    prisma.business.findUnique({
      where: { id: businessId },
      select: { name: true },
    }),
    prisma.salesOrder.aggregate({
      where: {
        businessId,
        status: { in: [...REVENUE_STATUSES] },
        ...dateWhere,
        ...locationWhere,
      },
      _sum: { total: true },
      _count: { _all: true },
    }),
    prisma.salesOrder.count({
      where: {
        businessId,
        status: 'PENDING',
        ...dateWhere,
        ...locationWhere,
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
      where: { businessId, ...dateWhere, ...locationWhere },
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
    prisma.$queryRaw<Array<{ label: string; units: bigint }>>`
      SELECT
        COALESCE(c.name, 'General') AS "label",
        COALESCE(SUM(sl.quantity), 0)::bigint AS "units"
      FROM "Product" p
      LEFT JOIN "Category" c ON c.id = p."categoryId"
      LEFT JOIN "StockLevel" sl
        ON sl."productId" = p.id
        AND sl."businessId" = ${businessId}
        ${locationId ? Prisma.sql`AND sl."locationId" = ${locationId}` : Prisma.empty}
      WHERE p."businessId" = ${businessId}
        AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
      GROUP BY COALESCE(c.name, 'General')
      ORDER BY "units" DESC, "label" ASC
      LIMIT 4
    `,
    prisma.$queryRaw<
      Array<{
        branchId: string;
        branchName: string;
        salesToday: string;
        salesPeriod: string;
        unitsInStock: number;
        lowStockCount: number;
      }>
    >`
      WITH branch_stock AS (
        SELECT
          l.id AS "branchId",
          l.name AS "branchName",
          COALESCE(SUM(sl.quantity), 0)::int AS "unitsInStock"
        FROM "Location" l
        LEFT JOIN "StockLevel" sl
          ON sl."locationId" = l.id AND sl."businessId" = ${businessId}
        LEFT JOIN "Product" p
          ON p.id = sl."productId" AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
        WHERE l."businessId" = ${businessId} AND l.active = true
        GROUP BY l.id, l.name
      ),
      branch_low AS (
        SELECT
          l.id AS "branchId",
          COUNT(p.id) FILTER (WHERE COALESCE(sl.quantity, 0) <= p."reorderPoint")::int AS "lowStockCount"
        FROM "Location" l
        CROSS JOIN "Product" p
        LEFT JOIN "StockLevel" sl
          ON sl."locationId" = l.id
          AND sl."productId" = p.id
          AND sl."businessId" = ${businessId}
        WHERE l."businessId" = ${businessId}
          AND l.active = true
          AND p."businessId" = ${businessId}
          AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
        GROUP BY l.id
      ),
      order_locations AS (
        SELECT DISTINCT ON (
          CASE
            WHEN sm.reason LIKE 'Order %' THEN SUBSTRING(sm.reason FROM 7)
            ELSE sm.reason
          END
        )
          CASE
            WHEN sm.reason LIKE 'Order %' THEN SUBSTRING(sm.reason FROM 7)
            ELSE sm.reason
          END AS "orderNumber",
          sm."locationId"
        FROM "StockMovement" sm
        WHERE sm."businessId" = ${businessId}
          AND sm.type = 'SALE'
        ORDER BY
          CASE
            WHEN sm.reason LIKE 'Order %' THEN SUBSTRING(sm.reason FROM 7)
            ELSE sm.reason
          END,
          sm."createdAt" ASC
      ),
      branch_sales AS (
        SELECT
          ol."locationId" AS "branchId",
          COALESCE(SUM(so.total) FILTER (
            WHERE (so."createdAt" AT TIME ZONE 'Africa/Addis_Ababa')::date = (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date
          ), 0)::numeric(20, 2)::text AS "salesToday",
          COALESCE(SUM(so.total), 0)::numeric(20, 2)::text AS "salesPeriod"
        FROM "SalesOrder" so
        INNER JOIN order_locations ol ON ol."orderNumber" = so."orderNumber"
        WHERE so."businessId" = ${businessId}
          AND so.status = 'COMPLETED'
          ${fromCondition}
          ${toCondition}
        GROUP BY ol."locationId"
      )
      SELECT
        bs."branchId",
        bs."branchName",
        COALESCE(bsl."salesToday", '0.00') AS "salesToday",
        COALESCE(bsl."salesPeriod", '0.00') AS "salesPeriod",
        bs."unitsInStock",
        COALESCE(bl."lowStockCount", 0)::int AS "lowStockCount"
      FROM branch_stock bs
      LEFT JOIN branch_low bl ON bl."branchId" = bs."branchId"
      LEFT JOIN branch_sales bsl ON bsl."branchId" = bs."branchId"
      ORDER BY bs."branchName" ASC
    `,
  ]);

  const totalSales = revenueAgg._sum.total ? revenueAgg._sum.total.toFixed(2) : '0.00';
  const completedOrders = revenueAgg._count._all;

  const stats: OwnerDashboardSummary['stats'] = [
    {
      id: 'stock-units',
      label: 'Units in Stock',
      value: String(stock.stockUnits),
      unit: 'units',
      subtitle: `${totalProducts} active products`,
      tone: 'neutral',
      href: '/stock',
    },
    {
      id: 'stock-value',
      label: 'Stock Value',
      value: stock.stockValue,
      unit: 'ETB',
      subtitle: 'Valued at cost',
      tone: 'success',
      href: '/reports',
    },
    {
      id: 'total-sales',
      label: 'Total Sales',
      value: totalSales,
      unit: 'ETB',
      subtitle: `${completedOrders} completed orders`,
      tone: 'success',
      href: '/orders',
    },
    {
      id: 'low-stock',
      label: 'Low Stock Items',
      value: String(stock.lowStockCount),
      subtitle: stock.lowStockCount > 0 ? 'Needs restocking' : 'All stocked',
      tone: stock.lowStockCount > 0 ? 'warning' : 'success',
      href: '/stock',
    },
  ];

  const categories = categoryRows.map((c) => ({
    label: c.label,
    percent: stock.stockUnits > 0 ? Math.round((Number(c.units) / stock.stockUnits) * 100) : 0,
  }));

  const ownerSummary: OwnerDashboardSummary = {
    businessName: business?.name ?? '',
    totalSales,
    completedOrders,
    pendingOrders,
    totalProducts,
    ...stock,
    stats,
    throughput: throughputRows.map((t) => ({
      day: t.day,
      inbound: Number(t.inbound),
      outbound: Number(t.outbound),
    })),
    attentionItems: attentionRows.map((r) => ({
      id: r.id,
      name: r.name,
      sku: r.sku,
      left: Number(r.left),
    })),
    categories,
    recentOrders: recentOrderRows.map((o) => ({
      id: o.id,
      orderNo: o.orderNumber,
      customer: o.customer?.name ?? 'Walk-in customer',
      status: o.status === 'COMPLETED' ? 'FULFILLED' : 'CONFIRMED',
      amount: o.total.toFixed(2),
      createdAt: o.createdAt.toISOString(),
    })),
    byBranch: branchRows.map((b) => ({
      branchId: b.branchId,
      branchName: b.branchName,
      salesToday: b.salesToday,
      salesPeriod: b.salesPeriod,
      unitsInStock: Number(b.unitsInStock),
      lowStockCount: Number(b.lowStockCount),
    })),
  };

  return ownerSummary;
}
