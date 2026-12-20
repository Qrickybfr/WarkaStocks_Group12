import type { RequestContext } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type {
  OrderStatus,
  SalesReportResponse,
  SalesReportRow,
  SalesReportSummary,
  StockReportResponse,
  StockReportRow,
} from './contract';
import { UTF8_BOM, toCsvRow } from './csv';
import {
  ACTIVE_PRODUCTS_ONLY,
  REVENUE_STATUSES,
  buildDateRangeFilter,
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

const SALES_ORDER_BY = [
  { createdAt: 'desc' as const },
  { id: 'asc' as const },
];

function requireBusiness(ctx: RequestContext): string {
  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Tenant business context is required');
  }
  return ctx.businessId;
}

function buildSalesWhere(businessId: string, query: SalesReportQuery) {
  const createdAtFilter = buildDateRangeFilter(query.from, query.to);
  return {
    businessId,
    // FRONTEND: When `status` is omitted, defaults to REVENUE_STATUSES (['COMPLETED']).
    status: query.status ? query.status : { in: [...REVENUE_STATUSES] },
    ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
  };
}

function buildStockWhere(businessId: string) {
  return {
    businessId,
    // FRONTEND: Excludes inactive products when ACTIVE_PRODUCTS_ONLY is true (matches dashboard).
    ...(ACTIVE_PRODUCTS_ONLY ? { product: { active: true } } : {}),
  };
}

interface RawSalesRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  total: { toFixed(digits?: number): string };
  createdAt: Date;
  customer: { name: string } | null;
  _count: { items: number };
}

function mapSalesRow(order: RawSalesRow): SalesReportRow {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    customerName: order.customer ? order.customer.name : null,
    itemCount: order._count.items,
    // FRONTEND: Money is an exact two-decimal ETB string — format for display only, never sum with parseFloat.
    total: order.total.toFixed(2),
    // FRONTEND: Dates are ISO 8601 UTC — display with Intl.DateTimeFormat({ timeZone: 'Africa/Addis_Ababa' }).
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
  productIds: string[]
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
      ...(ACTIVE_PRODUCTS_ONLY ? { product: { active: true } } : {}),
    },
    _sum: { quantity: true },
  });

  for (const entry of grouped as Array<{ productId: string; _sum: { quantity: number | null } }>) {
    totals.set(entry.productId, entry._sum.quantity ?? 0);
  }
  return totals;
}

function mapStockRows(
  rows: RawStockRow[],
  productTotals: Map<string, number>
): StockReportRow[] {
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
      // FRONTEND: lowStock is based on the product's TOTAL quantity across all locations, while quantity is per-location.
      lowStock: productTotal <= level.product.reorderPoint,
    };
  });
}

/**
 * Returns a DB-paginated sales report plus a summary over the filtered range.
 *
 * - **Inputs:** `ctx` (authenticated tenant context), `query` (optional `from`,
 *   `to`, `status`, `page`, `pageSize`). Defaults to `REVENUE_STATUSES`.
 * - **Output:** `SalesReportResponse` (`{ items, page, pageSize, total, summary }`).
 * - **Roles:** `BUSINESS_ADMIN` (enforced via `reports:read`).
 * - **Errors:** `403 FORBIDDEN` when `ctx.businessId` is missing.
 */
export async function salesReport(
  ctx: RequestContext,
  query: Record<string, unknown>
): Promise<SalesReportResponse> {
  const businessId = requireBusiness(ctx);
  // FRONTEND: Pagination defaults to page=1, pageSize=20 (max 100); total covers all matching rows.
  const { page, pageSize, skip, take } = parsePagination(query);
  const where = buildSalesWhere(businessId, query as SalesReportQuery);

  const [orders, total, agg] = await Promise.all([
    prisma.salesOrder.findMany({
      where,
      orderBy: SALES_ORDER_BY,
      skip,
      take,
      include: {
        customer: { select: { name: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.salesOrder.count({ where }),
    prisma.salesOrder.aggregate({
      where,
      _sum: { total: true },
      _count: { _all: true },
    }),
  ]);

  const items = (orders as unknown as RawSalesRow[]).map(mapSalesRow);
  const summary: SalesReportSummary = {
    totalSales: agg._sum.total ? agg._sum.total.toFixed(2) : '0.00',
    orderCount: agg._count._all,
  };

  return {
    ...paginatedResponse(items, page, pageSize, total),
    summary,
  };
}

/**
 * Returns a DB-paginated per-location stock report ordered by product name,
 * productId, location name, locationId. Respects `ACTIVE_PRODUCTS_ONLY`.
 *
 * - **Inputs:** `ctx` (authenticated tenant context), `query` (`page`, `pageSize`).
 * - **Output:** `StockReportResponse` (`{ items, page, pageSize, total }`).
 * - **Roles:** `BUSINESS_ADMIN`, `STOREKEEPER` (enforced via `reports:stock`).
 * - **Errors:** `403 FORBIDDEN` when `ctx.businessId` is missing.
 */
export async function stockReport(
  ctx: RequestContext,
  query: Record<string, unknown>
): Promise<StockReportResponse> {
  const businessId = requireBusiness(ctx);
  const { page, pageSize, skip, take } = parsePagination(query);
  const where = buildStockWhere(businessId);

  const [rows, total] = await Promise.all([
    prisma.stockLevel.findMany({
      where,
      include: {
        product: { select: { sku: true, name: true, reorderPoint: true } },
        location: { select: { name: true } },
      },
      orderBy: STOCK_ORDER_BY,
      skip,
      take,
    }),
    prisma.stockLevel.count({ where }),
  ]);

  const typedRows = rows as unknown as RawStockRow[];
  const productIds = Array.from(new Set(typedRows.map((row) => row.productId)));
  const productTotals = await fetchProductTotals(businessId, productIds);

  return paginatedResponse(mapStockRows(typedRows, productTotals), page, pageSize, total);
}

/**
 * Streams sales report rows as UTF-8 CSV chunks in DB batches of `CSV_BATCH_SIZE`.
 * Executes the first database query BEFORE yielding the BOM + header so any
 * initial DB failure propagates as a normal JSON error before headers are sent.
 *
 * - **Inputs:** `ctx` (authenticated tenant context), `query` (optional `from`, `to`, `status`).
 * - **Output:** Async generator yielding CSV string chunks (first chunk includes BOM + header).
 * - **Roles:** `BUSINESS_ADMIN` (enforced via `reports:read`).
 * - **Errors:** `403 FORBIDDEN` when `ctx.businessId` is missing.
 */
export async function* streamSalesCsv(
  ctx: RequestContext,
  query: SalesReportQuery
): AsyncGenerator<string> {
  const businessId = requireBusiness(ctx);
  const where = buildSalesWhere(businessId, query);

  // Execute the first DB batch BEFORE yielding anything so errors return JSON 500
  let batch = (await prisma.salesOrder.findMany({
    where,
    orderBy: SALES_ORDER_BY,
    skip: 0,
    take: CSV_BATCH_SIZE,
    include: {
      customer: { select: { name: true } },
      _count: { select: { items: true } },
    },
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
      include: {
        customer: { select: { name: true } },
        _count: { select: { items: true } },
      },
    })) as unknown as RawSalesRow[];
  }
}

/**
 * Streams per-location stock rows as UTF-8 CSV chunks in DB batches of `CSV_BATCH_SIZE`.
 * Executes the first database query BEFORE yielding the BOM + header so any
 * initial DB failure propagates as a normal JSON error before headers are sent.
 *
 * - **Inputs:** `ctx` (authenticated tenant context).
 * - **Output:** Async generator yielding CSV string chunks (first chunk includes BOM + header).
 * - **Roles:** `BUSINESS_ADMIN`, `STOREKEEPER` (enforced via `reports:stock`).
 * - **Errors:** `403 FORBIDDEN` when `ctx.businessId` is missing.
 */
export async function* streamStockCsv(ctx: RequestContext): AsyncGenerator<string> {
  const businessId = requireBusiness(ctx);
  const where = buildStockWhere(businessId);

  // Execute the first DB batch BEFORE yielding anything so errors return JSON 500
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
    const productTotals = await fetchProductTotals(businessId, productIds);
    const items = mapStockRows(batch, productTotals);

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
