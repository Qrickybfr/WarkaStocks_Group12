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
  NotificationItem,
  NotificationsResponse,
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

  const locationWhere = locationId ? { locationId } : {};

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
    openPurchases,
    latestRun,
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
        TO_CHAR(DATE_TRUNC('day', sm."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Addis_Ababa'), 'YYYY-MM-DD') AS "day",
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
      branch_sales AS (
        SELECT
          so."locationId" AS "branchId",
          COALESCE(SUM(so.total) FILTER (
            WHERE (so."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Addis_Ababa')::date = (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date
          ), 0)::numeric(20, 2)::text AS "salesToday",
          COALESCE(SUM(so.total), 0)::numeric(20, 2)::text AS "salesPeriod"
        FROM "SalesOrder" so
        WHERE so."businessId" = ${businessId}
          AND so.status = 'COMPLETED'
          ${fromCondition}
          ${toCondition}
        GROUP BY so."locationId"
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
    prisma.purchaseOrder.findMany({
      where: {
        businessId,
        status: { in: ['ISSUED', 'PARTIALLY_RECEIVED'] },
        ...locationWhere,
      },
      orderBy: [{ expectedDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      select: {
        id: true,
        poNumber: true,
        expectedDate: true,
        supplier: { select: { name: true } },
        location: { select: { name: true } },
        items: { select: { quantityOrdered: true, quantityReceived: true, unitCost: true } },
      },
    }),
    prisma.restockRun.findFirst({
      where: { businessId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { createdAt: true, recommendedCount: true, productsEvaluated: true },
    }),
  ]);

  const totalSales = revenueAgg._sum.total ? revenueAgg._sum.total.toFixed(2) : '0.00';
  const completedOrders = revenueAgg._count._all;

  const now = new Date();
  let outstandingValue = new Prisma.Decimal(0);
  for (const po of openPurchases) {
    for (const item of po.items) {
      outstandingValue = outstandingValue.add(
        item.unitCost.mul(item.quantityOrdered - item.quantityReceived)
      );
    }
  }
  const deliveries = openPurchases.map((po) => ({
    id: po.id,
    poNumber: po.poNumber,
    supplierName: po.supplier.name,
    branchName: po.location?.name ?? null,
    expectedDate: po.expectedDate?.toISOString() ?? null,
    overdue: po.expectedDate !== null && po.expectedDate < now,
  }));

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
      status: o.status === 'COMPLETED' ? 'FULFILLED' : o.status,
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
    purchasing: {
      openCount: deliveries.length,
      outstandingValue: outstandingValue.toFixed(2),
      overdueCount: deliveries.filter((d) => d.overdue).length,
      upcoming: deliveries.slice(0, 5),
    },
    restockForecast: latestRun
      ? {
          ranAt: latestRun.createdAt.toISOString(),
          recommendedCount: latestRun.recommendedCount,
          productsEvaluated: latestRun.productsEvaluated,
        }
      : null,
  };

  return ownerSummary;
}

const MAX_NOTIFICATIONS = 20;

/** Stock and delivery alerts for the bell, following the business's alert settings. */
export async function getNotifications(ctx: RequestContext): Promise<NotificationsResponse> {
  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Tenant business context is required');
  }
  const { businessId } = ctx;

  const [setting, user] = await Promise.all([
    prisma.businessSetting.findUnique({
      where: { businessId },
      select: { lowStockAlertsEnabled: true, restockSettings: true },
    }),
    prisma.user.findUnique({ where: { id: ctx.userId }, select: { locationId: true } }),
  ]);
  const restock = (setting?.restockSettings ?? {}) as Record<string, unknown>;
  const alertsOn = setting?.lowStockAlertsEnabled ?? true;
  const showLow = alertsOn && restock.notifyLowStock !== false;
  const showOut = alertsOn && restock.notifyOutOfStock !== false;
  const locationId = ctx.role === 'STOREKEEPER' ? (user?.locationId ?? null) : null;

  const [stock, overdue] = await Promise.all([
    prisma.$queryRaw<
      Array<{ id: string; name: string; sku: string; left: number; reorderPoint: number }>
    >`
      SELECT p.id, p.name, p.sku, p."reorderPoint", COALESCE(SUM(sl.quantity), 0)::int AS "left"
      FROM "Product" p
      LEFT JOIN "StockLevel" sl
        ON sl."productId" = p.id
        ${locationId ? Prisma.sql`AND sl."locationId" = ${locationId}` : Prisma.empty}
      WHERE p."businessId" = ${businessId} AND p.active = true
      GROUP BY p.id
      HAVING COALESCE(SUM(sl.quantity), 0) <= p."reorderPoint"
      ORDER BY "left" ASC, p.name ASC
    `,
    prisma.purchaseOrder.findMany({
      where: {
        businessId,
        status: { in: ['ISSUED', 'PARTIALLY_RECEIVED'] },
        expectedDate: { lt: new Date() },
        ...(locationId ? { locationId } : {}),
      },
      orderBy: { expectedDate: 'asc' },
      select: { id: true, poNumber: true, supplier: { select: { name: true } } },
    }),
  ]);

  const outOfStock: NotificationItem[] = stock
    .filter((p) => showOut && p.left <= 0)
    .map((p) => ({
      id: `stock:${p.id}`,
      type: 'OUT_OF_STOCK',
      title: `${p.name} is out of stock`,
      detail: p.sku,
      href: `/products?q=${encodeURIComponent(p.sku)}`,
    }));
  const lowStock: NotificationItem[] = stock
    .filter((p) => showLow && p.left > 0)
    .map((p) => ({
      id: `stock:${p.id}`,
      type: 'LOW_STOCK',
      title: `${p.name} is running low`,
      detail: `${p.left} left, reorder point ${p.reorderPoint}`,
      href: `/products?q=${encodeURIComponent(p.sku)}`,
    }));
  const deliveries: NotificationItem[] = overdue.map((po) => ({
    id: `po:${po.id}`,
    type: 'OVERDUE_DELIVERY',
    title: `${po.poNumber} is overdue`,
    detail: po.supplier.name,
    href: `/purchases/${po.id}`,
  }));

  const items = [...outOfStock, ...deliveries, ...lowStock];
  return { items: items.slice(0, MAX_NOTIFICATIONS), total: items.length };
}
