import { Prisma } from '@prisma/client';
import type { RequestContext } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import type {
  BusinessReportBranchRow,
  BusinessReportDailyPoint,
  BusinessReportResponse,
  OrderStatus,
  PurchaseReportResponse,
  PurchaseReportRow,
  SalesReportResponse,
  SalesReportRow,
  StockReportResponse,
} from './contract';
import { UTF8_BOM, toCsvRow } from './csv';
import {
  ACTIVE_PRODUCTS_ONLY,
  REVENUE_STATUSES,
  buildDateRangeFilter,
  type BusinessReportQuery,
  type PurchaseReportQuery,
  type SalesReportQuery,
} from './schema';

export const CSV_BATCH_SIZE = 1000;

export const SALES_CSV_HEADERS = [
  'id',
  'orderNumber',
  'status',
  'customerName',
  'itemCount',
  'total',
  'createdAt',
  'customerPhone',
  'branchName',
  'soldBy',
] as const;

export const STOCK_CSV_HEADERS = [
  'productId',
  'sku',
  'name',
  'locationId',
  'locationName',
  'quantity',
  'reorderPoint',
  'lowStock',
] as const;

const STOCK_ORDER_BY = [
  { product: { name: 'asc' as const } },
  { productId: 'asc' as const },
  { location: { name: 'asc' as const } },
  { locationId: 'asc' as const },
];

const SALES_CSV_INCLUDE = {
  customer: { select: { name: true, phone: true } },
  location: { select: { name: true } },
  creator: { select: { name: true } },
  _count: { select: { items: true } },
} as const;

const SALES_ORDER_BY = [
  { createdAt: 'desc' as const },
  { id: 'asc' as const },
];

const shortDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
});

const fullDateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function formatShortLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return shortDateFormatter.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

function formatFullLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return fullDateFormatter.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

function getAddisTodayKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Addis_Ababa',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function addDaysToKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utcNoon = Date.UTC(y, m - 1, d, 12, 0, 0) + deltaDays * 86_400_000;
  return new Date(utcNoon).toISOString().slice(0, 10);
}

function requireBusiness(ctx: RequestContext): string {
  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Tenant business context is required');
  }
  return ctx.businessId;
}

async function assertLocationBelongs(businessId: string, locationId?: string): Promise<void> {
  if (!locationId) return;
  const loc = await prisma.location.findFirst({
    where: { id: locationId, businessId },
    select: { id: true },
  });
  if (!loc) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
  }
}

function buildSalesWhere(businessId: string, query: SalesReportQuery) {
  const createdAtFilter = buildDateRangeFilter(query.from, query.to);
  return {
    businessId,
    status: query.status ? query.status : { in: [...REVENUE_STATUSES] },
    ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
    ...(query.locationId ? { locationId: query.locationId } : {}),
  };
}

function buildStockWhere(businessId: string, locationId?: string) {
  return {
    businessId,
    ...(locationId ? { locationId } : {}),
    ...(ACTIVE_PRODUCTS_ONLY ? { product: { active: true } } : {}),
  };
}

interface RawSalesRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  total: { toFixed(digits?: number): string };
  createdAt: Date;
  customer: { name: string; phone: string } | null;
  location: { name: string } | null;
  creator: { name: string };
  _count: { items: number };
}

function mapSalesRow(order: RawSalesRow): SalesReportRow {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    customerName: order.customer ? order.customer.name : null,
    itemCount: order._count.items,
    total: order.total.toFixed(2),
    createdAt: order.createdAt.toISOString(),
  };
}

interface RawStockRow {
  productId: string;
  locationId: string;
  quantity: number;
  product: { sku: string; name: string; reorderPoint: number };
  location: { name: string };
}

async function fetchProductTotals(
  businessId: string,
  productIds: string[],
  locationId?: string
): Promise<Map<string, number>> {
  const totals = new Map<string, number>();
  if (productIds.length === 0) {
    return totals;
  }

  const grouped = await prisma.stockLevel.groupBy({
    by: ['productId'],
    where: {
      businessId,
      productId: { in: productIds },
      ...(locationId ? { locationId } : {}),
      ...(ACTIVE_PRODUCTS_ONLY ? { product: { active: true } } : {}),
    },
    _sum: { quantity: true },
  });

  for (const entry of grouped as Array<{ productId: string; _sum: { quantity: number | null } }>) {
    totals.set(entry.productId, entry._sum.quantity ?? 0);
  }
  return totals;
}

function mapStockCsvRows(
  rows: RawStockRow[],
  productTotals: Map<string, number>
) {
  return rows.map((level: RawStockRow) => {
    const productTotal = productTotals.get(level.productId) ?? 0;
    return {
      productId: level.productId,
      sku: level.product.sku,
      name: level.product.name,
      locationId: level.locationId,
      locationName: level.location.name,
      quantity: level.quantity,
      reorderPoint: level.product.reorderPoint,
      lowStock: productTotal <= level.product.reorderPoint,
    };
  });
}

export async function salesReport(
  ctx: RequestContext,
  query: Record<string, unknown>
): Promise<SalesReportResponse> {
  const businessId = requireBusiness(ctx);
  const typedQuery = query as SalesReportQuery;
  await assertLocationBelongs(businessId, typedQuery.locationId);

  const createdAtFilter = buildDateRangeFilter(typedQuery.from, typedQuery.to);
  const statuses = typedQuery.status ? [typedQuery.status] : [...REVENUE_STATUSES];
  const locationId = typedQuery.locationId;

  const statusCondition = Prisma.sql`so.status::text = ANY(${statuses}::text[])`;
  const fromCondition = createdAtFilter?.gte
    ? Prisma.sql`AND so."createdAt" >= ${createdAtFilter.gte}`
    : Prisma.empty;
  const toCondition = createdAtFilter?.lt
    ? Prisma.sql`AND so."createdAt" < ${createdAtFilter.lt}`
    : createdAtFilter?.lte
      ? Prisma.sql`AND so."createdAt" <= ${createdAtFilter.lte}`
      : Prisma.empty;
  const locCondition = locationId
    ? Prisma.sql`AND so."locationId" = ${locationId}`
    : Prisma.empty;

  const [summaryRows, dailyRows, topProductRows, orderRows, branchRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{ totalSales: string; orderCount: number; averageOrder: string; unitsSold: number }>
    >`
      SELECT
        COALESCE(SUM(so.total), 0)::numeric(20, 2)::text AS "totalSales",
        COUNT(DISTINCT so.id)::int AS "orderCount",
        CASE
          WHEN COUNT(DISTINCT so.id) > 0
          THEN (COALESCE(SUM(so.total), 0) / COUNT(DISTINCT so.id))::numeric(20, 2)::text
          ELSE '0.00'
        END AS "averageOrder",
        COALESCE((
          SELECT SUM(soi.quantity)
          FROM "SalesOrderItem" soi
          INNER JOIN "SalesOrder" so2 ON so2.id = soi."salesOrderId"
          WHERE so2."businessId" = ${businessId}
            AND so2.status::text = ANY(${statuses}::text[])
            ${createdAtFilter?.gte ? Prisma.sql`AND so2."createdAt" >= ${createdAtFilter.gte}` : Prisma.empty}
            ${createdAtFilter?.lt ? Prisma.sql`AND so2."createdAt" < ${createdAtFilter.lt}` : createdAtFilter?.lte ? Prisma.sql`AND so2."createdAt" <= ${createdAtFilter.lte}` : Prisma.empty}
            ${locationId ? Prisma.sql`AND so2."locationId" = ${locationId}` : Prisma.empty}
        ), 0)::int AS "unitsSold"
      FROM "SalesOrder" so
      WHERE so."businessId" = ${businessId}
        AND ${statusCondition}
        ${fromCondition}
        ${toCondition}
        ${locCondition}
    `,
    prisma.$queryRaw<Array<{ date: string; total: string; orders: number }>>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', so."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Addis_Ababa'), 'YYYY-MM-DD') AS "date",
        COALESCE(SUM(so.total), 0)::numeric(20, 2)::text AS "total",
        COUNT(*)::int AS "orders"
      FROM "SalesOrder" so
      WHERE so."businessId" = ${businessId}
        AND ${statusCondition}
        ${fromCondition}
        ${toCondition}
        ${locCondition}
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    prisma.$queryRaw<
      Array<{ productId: string; name: string; sku: string; units: number; revenue: string }>
    >`
      SELECT
        p.id AS "productId",
        p.name,
        p.sku,
        COALESCE(SUM(soi.quantity), 0)::int AS "units",
        COALESCE(SUM(soi."lineTotal"), 0)::numeric(20, 2)::text AS "revenue"
      FROM "SalesOrderItem" soi
      INNER JOIN "SalesOrder" so ON so.id = soi."salesOrderId"
      INNER JOIN "Product" p ON p.id = soi."productId"
      WHERE so."businessId" = ${businessId}
        AND ${statusCondition}
        ${fromCondition}
        ${toCondition}
        ${locCondition}
      GROUP BY p.id, p.name, p.sku
      ORDER BY SUM(soi."lineTotal") DESC, "units" DESC, p.name ASC
      LIMIT 10
    `,
    prisma.$queryRaw<
      Array<{
        orderId: string;
        orderNo: string;
        customerName: string;
        customerPhone: string | null;
        branchName: string | null;
        soldBy: string;
        date: string;
        units: number;
        total: string;
      }>
    >`
      SELECT
        so.id AS "orderId",
        so."orderNumber" AS "orderNo",
        COALESCE(c.name, 'Walk-in customer') AS "customerName",
        c.phone AS "customerPhone",
        l.name AS "branchName",
        u.name AS "soldBy",
        TO_CHAR(so."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Addis_Ababa', 'YYYY-MM-DD') AS "date",
        COALESCE(SUM(soi.quantity), 0)::int AS "units",
        so.total::numeric(20, 2)::text AS "total"
      FROM "SalesOrder" so
      INNER JOIN "User" u ON u.id = so."createdBy"
      LEFT JOIN "Customer" c ON c.id = so."customerId"
      LEFT JOIN "Location" l ON l.id = so."locationId"
      LEFT JOIN "SalesOrderItem" soi ON soi."salesOrderId" = so.id
      WHERE so."businessId" = ${businessId}
        AND ${statusCondition}
        ${fromCondition}
        ${toCondition}
        ${locCondition}
      GROUP BY so.id, so."orderNumber", c.name, c.phone, l.name, u.name, so."createdAt", so.total
      ORDER BY so."createdAt" DESC, so.id ASC
      LIMIT 100
    `,
    prisma.$queryRaw<
      Array<{ locationId: string | null; branchName: string; orders: number; total: string }>
    >`
      SELECT
        l.id AS "locationId",
        COALESCE(l.name, 'No branch recorded') AS "branchName",
        COUNT(*)::int AS "orders",
        COALESCE(SUM(so.total), 0)::numeric(20, 2)::text AS "total"
      FROM "SalesOrder" so
      LEFT JOIN "Location" l ON l.id = so."locationId"
      WHERE so."businessId" = ${businessId}
        AND ${statusCondition}
        ${fromCondition}
        ${toCondition}
        ${locCondition}
      GROUP BY l.id, l.name
      ORDER BY SUM(so.total) DESC, l.name ASC
    `,
  ]);

  const summary = summaryRows[0] ?? {
    totalSales: '0.00',
    orderCount: 0,
    averageOrder: '0.00',
    unitsSold: 0,
  };

  return {
    summary: {
      totalSales: summary.totalSales,
      orderCount: Number(summary.orderCount),
      averageOrder: summary.averageOrder,
      unitsSold: Number(summary.unitsSold),
    },
    daily: dailyRows.map((d) => ({
      date: d.date,
      total: d.total,
      orders: Number(d.orders),
    })),
    topProducts: topProductRows.map((p) => ({
      productId: p.productId,
      name: p.name,
      sku: p.sku,
      units: Number(p.units),
      revenue: p.revenue,
    })),
    orders: orderRows.map((o) => ({
      orderId: o.orderId,
      orderNo: o.orderNo,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      branchName: o.branchName,
      soldBy: o.soldBy,
      date: o.date,
      units: Number(o.units),
      total: o.total,
    })),
    byBranch: branchRows.map((b) => ({
      locationId: b.locationId,
      branchName: b.branchName,
      orders: Number(b.orders),
      total: b.total,
    })),
  };
}

export async function stockReport(
  ctx: RequestContext,
  query: Record<string, unknown>
): Promise<StockReportResponse> {
  const businessId = requireBusiness(ctx);
  const locationId =
    typeof query.locationId === 'string' && query.locationId.trim()
      ? query.locationId.trim()
      : undefined;

  await assertLocationBelongs(businessId, locationId);

  const [summaryRows, byLocationRows, detailRows] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        productCount: number;
        totalUnits: number;
        lowStockCount: number;
        outOfStockCount: number;
        stockValueAtCost: string;
      }>
    >`
      SELECT
        COUNT(*)::int AS "productCount",
        COALESCE(SUM(t.total_qty), 0)::int AS "totalUnits",
        COUNT(*) FILTER (WHERE t.total_qty > 0 AND t.total_qty <= t."reorderPoint")::int AS "lowStockCount",
        COUNT(*) FILTER (WHERE t.total_qty <= 0)::int AS "outOfStockCount",
        COALESCE(SUM(t.total_qty * t."costPrice"), 0)::numeric(20, 2)::text AS "stockValueAtCost"
      FROM (
        SELECT
          p.id,
          p."reorderPoint",
          p."costPrice",
          COALESCE(SUM(sl.quantity), 0) AS total_qty
        FROM "Product" p
        LEFT JOIN "StockLevel" sl
          ON sl."productId" = p.id
          AND sl."businessId" = ${businessId}
          ${locationId ? Prisma.sql`AND sl."locationId" = ${locationId}` : Prisma.empty}
        WHERE p."businessId" = ${businessId}
          AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
        GROUP BY p.id, p."reorderPoint", p."costPrice"
      ) t
    `,
    prisma.$queryRaw<Array<{ locationId: string; locationName: string; units: number }>>`
      SELECT
        l.id AS "locationId",
        l.name AS "locationName",
        COALESCE(SUM(sl.quantity), 0)::int AS "units"
      FROM "Location" l
      LEFT JOIN "StockLevel" sl
        ON sl."locationId" = l.id AND sl."businessId" = ${businessId}
      LEFT JOIN "Product" p
        ON p.id = sl."productId" AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
      WHERE l."businessId" = ${businessId}
        AND l.active = true
        ${locationId ? Prisma.sql`AND l.id = ${locationId}` : Prisma.empty}
      GROUP BY l.id, l.name
      ORDER BY l.name ASC
    `,
    prisma.$queryRaw<
      Array<{
        productId: string;
        name: string;
        sku: string;
        locationName: string;
        quantity: number;
        reorderPoint: number;
        costPrice: string;
      }>
    >`
      SELECT
        p.id AS "productId",
        p.name,
        p.sku,
        l.name AS "locationName",
        sl.quantity::int AS "quantity",
        p."reorderPoint"::int AS "reorderPoint",
        p."costPrice"::numeric(12, 2)::text AS "costPrice"
      FROM "StockLevel" sl
      INNER JOIN "Product" p ON p.id = sl."productId"
      INNER JOIN "Location" l ON l.id = sl."locationId"
      WHERE sl."businessId" = ${businessId}
        AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
        ${locationId ? Prisma.sql`AND sl."locationId" = ${locationId}` : Prisma.empty}
      ORDER BY p.name ASC, p.id ASC, l.name ASC, l.id ASC
    `,
  ]);

  const summary = summaryRows[0] ?? {
    productCount: 0,
    totalUnits: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
    stockValueAtCost: '0.00',
  };

  return {
    summary: {
      productCount: Number(summary.productCount),
      totalUnits: Number(summary.totalUnits),
      lowStockCount: Number(summary.lowStockCount),
      outOfStockCount: Number(summary.outOfStockCount),
      stockValueAtCost: summary.stockValueAtCost,
    },
    byLocation: byLocationRows.map((l) => ({
      locationId: l.locationId,
      locationName: l.locationName,
      units: Number(l.units),
    })),
    rows: detailRows.map((r) => ({
      productId: r.productId,
      name: r.name,
      sku: r.sku,
      locationName: r.locationName,
      quantity: Number(r.quantity),
      reorderPoint: Number(r.reorderPoint),
      costPrice: r.costPrice,
    })),
  };
}

export async function businessReport(
  ctx: RequestContext,
  query: BusinessReportQuery
): Promise<BusinessReportResponse> {
  const businessId = requireBusiness(ctx);
  const days = (query.days ?? 30) as 7 | 30 | 90;
  const locationId = query.locationId;

  await assertLocationBelongs(businessId, locationId);

  const endKey = getAddisTodayKey();
  const startKey = addDaysToKey(endKey, -(days - 1));
  const nextDayKey = addDaysToKey(endKey, 1);

  const windowStart = new Date(`${startKey}T00:00:00+03:00`);
  const windowEnd = new Date(`${nextDayKey}T00:00:00+03:00`);

  // Goods booked in during the window, valued at the purchase order's unit cost.
  const receivedFrom = Prisma.sql`
    FROM "StockMovement" sm
    INNER JOIN "PurchaseOrder" po
      ON po."businessId" = sm."businessId" AND sm.reason = 'PO ' || po."poNumber"
    INNER JOIN "PurchaseOrderItem" poi
      ON poi."purchaseOrderId" = po.id AND poi."productId" = sm."productId"
    WHERE sm."businessId" = ${businessId}
      AND sm.type = 'RECEIPT'
      AND sm."createdAt" >= ${windowStart}
      AND sm."createdAt" < ${windowEnd}
      ${locationId ? Prisma.sql`AND sm."locationId" = ${locationId}` : Prisma.empty}
  `;

  const [dailySalesRows, dailyPurchaseRows, branchRows, summaryStockRows] = await Promise.all([
    prisma.$queryRaw<Array<{ date: string; sales: string }>>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', so."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Addis_Ababa'), 'YYYY-MM-DD') AS "date",
        COALESCE(SUM(so.total), 0)::numeric(20, 2)::text AS "sales"
      FROM "SalesOrder" so
      WHERE so."businessId" = ${businessId}
        AND so.status = 'COMPLETED'
        AND so."createdAt" >= ${windowStart}
        AND so."createdAt" < ${windowEnd}
        ${locationId ? Prisma.sql`AND so."locationId" = ${locationId}` : Prisma.empty}
      GROUP BY 1
    `,
    prisma.$queryRaw<Array<{ date: string; purchases: string }>>`
      SELECT
        TO_CHAR(DATE_TRUNC('day', sm."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Africa/Addis_Ababa'), 'YYYY-MM-DD') AS "date",
        COALESCE(SUM(sm.amount * poi."unitCost"), 0)::numeric(20, 2)::text AS "purchases"
      ${receivedFrom}
      GROUP BY 1
    `,
    prisma.$queryRaw<
      Array<{
        locationId: string;
        branchName: string;
        orders: number;
        sales: string;
        purchasesReceived: string;
        unitsInStock: number;
        stockValue: string;
        lowOrOutCount: number;
      }>
    >`
      WITH active_branches AS (
        SELECT l.id, l.name
        FROM "Location" l
        WHERE l."businessId" = ${businessId}
          AND l.active = true
          ${locationId ? Prisma.sql`AND l.id = ${locationId}` : Prisma.empty}
      ),
      branch_sales AS (
        SELECT
          so."locationId",
          COUNT(*)::int AS "orders",
          COALESCE(SUM(so.total), 0)::numeric(20, 2)::text AS "sales"
        FROM "SalesOrder" so
        WHERE so."businessId" = ${businessId}
          AND so.status = 'COMPLETED'
          AND so."createdAt" >= ${windowStart}
          AND so."createdAt" < ${windowEnd}
        GROUP BY so."locationId"
      ),
      branch_purchases AS (
        SELECT
          sm."locationId",
          COALESCE(SUM(sm.amount * poi."unitCost"), 0)::numeric(20, 2)::text AS "purchases"
        ${receivedFrom}
        GROUP BY sm."locationId"
      ),
      branch_stock AS (
        SELECT
          l.id AS "locationId",
          COALESCE(SUM(sl.quantity), 0)::int AS "unitsInStock",
          COALESCE(SUM(sl.quantity * p."costPrice"), 0)::numeric(20, 2)::text AS "stockValue"
        FROM active_branches l
        LEFT JOIN "StockLevel" sl ON sl."locationId" = l.id AND sl."businessId" = ${businessId}
        LEFT JOIN "Product" p ON p.id = sl."productId" AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
        GROUP BY l.id
      ),
      branch_low AS (
        SELECT
          l.id AS "locationId",
          COUNT(p.id) FILTER (WHERE COALESCE(sl.quantity, 0) <= p."reorderPoint")::int AS "lowOrOutCount"
        FROM active_branches l
        CROSS JOIN "Product" p
        LEFT JOIN "StockLevel" sl
          ON sl."locationId" = l.id AND sl."productId" = p.id AND sl."businessId" = ${businessId}
        WHERE p."businessId" = ${businessId}
          AND (${!ACTIVE_PRODUCTS_ONLY}::boolean OR p.active = true)
        GROUP BY l.id
      )
      SELECT
        ab.id AS "locationId",
        ab.name AS "branchName",
        COALESCE(bs."orders", 0)::int AS "orders",
        COALESCE(bs."sales", '0.00') AS "sales",
        COALESCE(bp."purchases", '0.00') AS "purchasesReceived",
        COALESCE(bst."unitsInStock", 0)::int AS "unitsInStock",
        COALESCE(bst."stockValue", '0.00') AS "stockValue",
        COALESCE(bl."lowOrOutCount", 0)::int AS "lowOrOutCount"
      FROM active_branches ab
      LEFT JOIN branch_sales bs ON bs."locationId" = ab.id
      LEFT JOIN branch_purchases bp ON bp."locationId" = ab.id
      LEFT JOIN branch_stock bst ON bst."locationId" = ab.id
      LEFT JOIN branch_low bl ON bl."locationId" = ab.id
      ORDER BY ab.name ASC
    `,
    prisma.$queryRaw<
      Array<{
        orderCount: number;
        totalSales: string;
        purchasesReceived: string;
      }>
    >`
      SELECT
        (
          SELECT COUNT(*)::int
          FROM "SalesOrder" so
          WHERE so."businessId" = ${businessId}
            AND so.status = 'COMPLETED'
            AND so."createdAt" >= ${windowStart}
            AND so."createdAt" < ${windowEnd}
            ${locationId ? Prisma.sql`AND so."locationId" = ${locationId}` : Prisma.empty}
        ) AS "orderCount",
        (
          SELECT COALESCE(SUM(so.total), 0)::numeric(20, 2)::text
          FROM "SalesOrder" so
          WHERE so."businessId" = ${businessId}
            AND so.status = 'COMPLETED'
            AND so."createdAt" >= ${windowStart}
            AND so."createdAt" < ${windowEnd}
            ${locationId ? Prisma.sql`AND so."locationId" = ${locationId}` : Prisma.empty}
        ) AS "totalSales",
        (
          SELECT COALESCE(SUM(sm.amount * poi."unitCost"), 0)::numeric(20, 2)::text
          ${receivedFrom}
        ) AS "purchasesReceived"
    `,
  ]);

  const salesByDate = new Map(dailySalesRows.map((r) => [r.date, r.sales]));
  const purchasesByDate = new Map(dailyPurchaseRows.map((r) => [r.date, r.purchases]));

  const daily: BusinessReportDailyPoint[] = [];
  for (let i = 0; i < days; i++) {
    const dateKey = addDaysToKey(startKey, i);
    const salesStr = salesByDate.get(dateKey) ?? '0.00';
    const purchasesStr = purchasesByDate.get(dateKey) ?? '0.00';
    daily.push({
      date: dateKey,
      label: formatShortLabel(dateKey),
      fullDate: formatFullLabel(dateKey),
      sales: Number(salesStr),
      purchases: Number(purchasesStr),
      salesFormatted: salesStr,
      purchasesFormatted: purchasesStr,
    });
  }

  const rows: BusinessReportBranchRow[] = branchRows.map((r) => ({
    locationId: r.locationId,
    branchName: r.branchName,
    orders: Number(r.orders),
    sales: r.sales,
    purchasesReceived: r.purchasesReceived,
    unitsInStock: Number(r.unitsInStock),
    stockValue: r.stockValue,
    lowOrOutCount: Number(r.lowOrOutCount),
  }));

  const aggSummary = summaryStockRows[0] ?? {
    orderCount: 0,
    totalSales: '0.00',
    purchasesReceived: '0.00',
  };

  let totalUnitsInStock = 0;
  let totalStockValueDec = new Prisma.Decimal(0);
  let totalLowOrOutCount = 0;

  for (const r of rows) {
    totalUnitsInStock += r.unitsInStock;
    totalStockValueDec = totalStockValueDec.add(new Prisma.Decimal(r.stockValue));
    totalLowOrOutCount += r.lowOrOutCount;
  }

  const total: BusinessReportBranchRow = {
    locationId: 'all',
    branchName: 'All Branches',
    orders: Number(aggSummary.orderCount),
    sales: aggSummary.totalSales,
    purchasesReceived: aggSummary.purchasesReceived,
    unitsInStock: totalUnitsInStock,
    stockValue: totalStockValueDec.toFixed(2),
    lowOrOutCount: totalLowOrOutCount,
  };

  const hasActivity =
    total.orders > 0 ||
    new Prisma.Decimal(total.purchasesReceived).gt(0) ||
    total.unitsInStock > 0;

  return {
    summary: {
      totalSales: total.sales,
      orderCount: total.orders,
      purchasesReceived: total.purchasesReceived,
      stockValueAtCost: total.stockValue,
      unitsInStock: total.unitsInStock,
      lowOrOutCount: total.lowOrOutCount,
    },
    daily,
    rows,
    total,
    hasActivity,
  };
}

export async function* streamSalesCsv(
  ctx: RequestContext,
  query: SalesReportQuery
): AsyncGenerator<string> {
  const businessId = requireBusiness(ctx);
  await assertLocationBelongs(businessId, query.locationId);
  const where = buildSalesWhere(businessId, query);

  let batch = (await prisma.salesOrder.findMany({
    where,
    orderBy: SALES_ORDER_BY,
    skip: 0,
    take: CSV_BATCH_SIZE,
    include: SALES_CSV_INCLUDE,
  })) as unknown as RawSalesRow[];

  const headerChunk = UTF8_BOM + toCsvRow(SALES_CSV_HEADERS);
  let skip = 0;
  let isFirst = true;

  while (true) {
    if (batch.length === 0) {
      if (isFirst) {
        yield headerChunk;
      }
      break;
    }

    let chunk = isFirst ? headerChunk : '';
    isFirst = false;

    for (const raw of batch) {
      const item = mapSalesRow(raw);
      chunk += toCsvRow([
        item.id,
        item.orderNumber,
        item.status,
        item.customerName ?? '',
        item.itemCount,
        item.total,
        item.createdAt,
        raw.customer?.phone ?? '',
        raw.location?.name ?? '',
        raw.creator.name,
      ]);
    }
    yield chunk;

    if (batch.length < CSV_BATCH_SIZE) {
      break;
    }
    skip += batch.length;

    batch = (await prisma.salesOrder.findMany({
      where,
      orderBy: SALES_ORDER_BY,
      skip,
      take: CSV_BATCH_SIZE,
      include: SALES_CSV_INCLUDE,
    })) as unknown as RawSalesRow[];
  }
}

export async function* streamStockCsv(
  ctx: RequestContext,
  query: { locationId?: string } = {}
): AsyncGenerator<string> {
  const businessId = requireBusiness(ctx);
  await assertLocationBelongs(businessId, query.locationId);
  const where = buildStockWhere(businessId, query.locationId);

  let batch = (await prisma.stockLevel.findMany({
    where,
    include: {
      product: { select: { sku: true, name: true, reorderPoint: true } },
      location: { select: { name: true } },
    },
    orderBy: STOCK_ORDER_BY,
    skip: 0,
    take: CSV_BATCH_SIZE,
  })) as unknown as RawStockRow[];

  const headerChunk = UTF8_BOM + toCsvRow(STOCK_CSV_HEADERS);
  let skip = 0;
  let isFirst = true;

  while (true) {
    if (batch.length === 0) {
      if (isFirst) {
        yield headerChunk;
      }
      break;
    }

    const productIds = Array.from(new Set(batch.map((row) => row.productId)));
    const productTotals = await fetchProductTotals(businessId, productIds, query.locationId);
    const items = mapStockCsvRows(batch, productTotals);

    let chunk = isFirst ? headerChunk : '';
    isFirst = false;

    for (const item of items) {
      chunk += toCsvRow([
        item.productId,
        item.sku,
        item.name,
        item.locationId,
        item.locationName,
        item.quantity,
        item.reorderPoint,
        item.lowStock,
      ]);
    }
    yield chunk;

    if (batch.length < CSV_BATCH_SIZE) {
      break;
    }
    skip += batch.length;

    batch = (await prisma.stockLevel.findMany({
      where,
      include: {
        product: { select: { sku: true, name: true, reorderPoint: true } },
        location: { select: { name: true } },
      },
      orderBy: STOCK_ORDER_BY,
      skip,
      take: CSV_BATCH_SIZE,
    })) as unknown as RawStockRow[];
  }
}

const PURCHASE_REPORT_ROW_LIMIT = 100;

export const PURCHASE_CSV_HEADERS = [
  'poNumber',
  'status',
  'supplierName',
  'branchName',
  'orderedAt',
  'expectedDate',
  'receivedAt',
  'unitsOrdered',
  'unitsReceived',
  'orderedValue',
  'receivedValue',
] as const;

const PURCHASE_REPORT_SELECT = {
  id: true,
  poNumber: true,
  status: true,
  locationId: true,
  supplierId: true,
  expectedDate: true,
  issuedAt: true,
  receivedAt: true,
  createdAt: true,
  supplier: { select: { name: true } },
  location: { select: { name: true } },
  items: { select: { quantityOrdered: true, quantityReceived: true, unitCost: true } },
} as const;

type PurchaseReportOrder = Prisma.PurchaseOrderGetPayload<{
  select: typeof PURCHASE_REPORT_SELECT;
}>;

/** Drafts and cancelled orders were never placed, so they only show when asked for. */
function buildPurchaseWhere(
  businessId: string,
  query: PurchaseReportQuery
): Prisma.PurchaseOrderWhereInput {
  const range = buildDateRangeFilter(query.from, query.to);
  return {
    businessId,
    status: query.status ?? { in: ['ISSUED', 'PARTIALLY_RECEIVED', 'RECEIVED'] },
    ...(query.locationId ? { locationId: query.locationId } : {}),
    ...(query.supplierId ? { supplierId: query.supplierId } : {}),
    ...(range ? { OR: [{ issuedAt: range }, { issuedAt: null, createdAt: range }] } : {}),
  };
}

function isOverdue(po: PurchaseReportOrder, now: Date): boolean {
  return (
    (po.status === 'ISSUED' || po.status === 'PARTIALLY_RECEIVED') &&
    po.expectedDate !== null &&
    po.expectedDate < now
  );
}

function purchaseFigures(po: PurchaseReportOrder) {
  let orderedValue = new Prisma.Decimal(0);
  let receivedValue = new Prisma.Decimal(0);
  let unitsOrdered = 0;
  let unitsReceived = 0;
  for (const item of po.items) {
    orderedValue = orderedValue.add(item.unitCost.mul(item.quantityOrdered));
    receivedValue = receivedValue.add(item.unitCost.mul(item.quantityReceived));
    unitsOrdered += item.quantityOrdered;
    unitsReceived += item.quantityReceived;
  }
  return { orderedValue, receivedValue, unitsOrdered, unitsReceived };
}

function mapPurchaseRow(po: PurchaseReportOrder, now: Date): PurchaseReportRow {
  const figures = purchaseFigures(po);
  return {
    purchaseOrderId: po.id,
    poNumber: po.poNumber,
    status: po.status,
    supplierName: po.supplier.name,
    branchName: po.location?.name ?? null,
    orderedAt: (po.issuedAt ?? po.createdAt).toISOString(),
    expectedDate: po.expectedDate?.toISOString() ?? null,
    receivedAt: po.receivedAt?.toISOString() ?? null,
    overdue: isOverdue(po, now),
    unitsOrdered: figures.unitsOrdered,
    unitsReceived: figures.unitsReceived,
    orderedValue: figures.orderedValue.toFixed(2),
    receivedValue: figures.receivedValue.toFixed(2),
  };
}

async function* purchaseBatches(
  where: Prisma.PurchaseOrderWhereInput
): AsyncGenerator<PurchaseReportOrder[]> {
  let cursor: string | undefined;
  while (true) {
    const batch: PurchaseReportOrder[] = await prisma.purchaseOrder.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: CSV_BATCH_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: PURCHASE_REPORT_SELECT,
    });
    if (batch.length > 0) yield batch;
    if (batch.length < CSV_BATCH_SIZE) return;
    cursor = batch[batch.length - 1].id;
  }
}

export async function purchaseReport(
  ctx: RequestContext,
  query: PurchaseReportQuery
): Promise<PurchaseReportResponse> {
  const businessId = requireBusiness(ctx);
  await assertLocationBelongs(businessId, query.locationId);

  interface Group {
    id: string | null;
    name: string;
    orders: number;
    ordered: Prisma.Decimal;
    received: Prisma.Decimal;
  }
  const now = new Date();
  const bySupplier = new Map<string, Group>();
  const byBranch = new Map<string, Group>();
  const orders: PurchaseReportRow[] = [];
  let orderedValue = new Prisma.Decimal(0);
  let receivedValue = new Prisma.Decimal(0);
  let orderCount = 0;
  let overdueCount = 0;

  const addTo = (
    groups: Map<string, Group>,
    id: string | null,
    name: string,
    figures: ReturnType<typeof purchaseFigures>
  ) => {
    const group = groups.get(id ?? '') ?? {
      id,
      name,
      orders: 0,
      ordered: new Prisma.Decimal(0),
      received: new Prisma.Decimal(0),
    };
    group.orders += 1;
    group.ordered = group.ordered.add(figures.orderedValue);
    group.received = group.received.add(figures.receivedValue);
    groups.set(id ?? '', group);
  };

  for await (const batch of purchaseBatches(buildPurchaseWhere(businessId, query))) {
    for (const po of batch) {
      const figures = purchaseFigures(po);
      orderCount += 1;
      orderedValue = orderedValue.add(figures.orderedValue);
      receivedValue = receivedValue.add(figures.receivedValue);
      if (isOverdue(po, now)) overdueCount += 1;
      addTo(bySupplier, po.supplierId, po.supplier.name, figures);
      addTo(byBranch, po.locationId, po.location?.name ?? 'No branch recorded', figures);
      if (orders.length < PURCHASE_REPORT_ROW_LIMIT) orders.push(mapPurchaseRow(po, now));
    }
  }

  const toRows = (groups: Map<string, Group>) =>
    [...groups.values()]
      .sort((a, b) => b.ordered.comparedTo(a.ordered) || a.name.localeCompare(b.name))
      .map((group) => ({
        id: group.id,
        name: group.name,
        orders: group.orders,
        orderedValue: group.ordered.toFixed(2),
        receivedValue: group.received.toFixed(2),
      }));

  return {
    summary: {
      orderCount,
      orderedValue: orderedValue.toFixed(2),
      receivedValue: receivedValue.toFixed(2),
      outstandingValue: orderedValue.sub(receivedValue).toFixed(2),
      overdueCount,
    },
    bySupplier: toRows(bySupplier),
    byBranch: toRows(byBranch),
    orders,
  };
}

export async function* streamPurchaseCsv(
  ctx: RequestContext,
  query: PurchaseReportQuery
): AsyncGenerator<string> {
  const businessId = requireBusiness(ctx);
  await assertLocationBelongs(businessId, query.locationId);
  const now = new Date();

  yield UTF8_BOM + toCsvRow(PURCHASE_CSV_HEADERS);
  for await (const batch of purchaseBatches(buildPurchaseWhere(businessId, query))) {
    let chunk = '';
    for (const po of batch) {
      const row = mapPurchaseRow(po, now);
      chunk += toCsvRow([
        row.poNumber,
        row.status,
        row.supplierName,
        row.branchName ?? '',
        row.orderedAt,
        row.expectedDate ?? '',
        row.receivedAt ?? '',
        row.unitsOrdered,
        row.unitsReceived,
        row.orderedValue,
        row.receivedValue,
      ]);
    }
    yield chunk;
  }
}
