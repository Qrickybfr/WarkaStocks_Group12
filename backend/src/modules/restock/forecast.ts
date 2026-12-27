import { POStatus } from '@prisma/client';
import { prisma, withDbReadRetry } from '../../shared/db';
import type { ExistingDraftPoDTO, RestockForecastDTO } from './schema';

export const MIN_HISTORY_DAYS = 28;
export const MAX_WINDOW_DAYS = 56;
const DEFAULT_REVIEW_PERIOD_DAYS = 7;
const DEFAULT_LEAD_TIME_DAYS = 7;
const MS_PER_DAY = 86_400_000;

export interface BusinessForecast {
  /** Every active product that has not been dismissed, ordered by name. */
  items: RestockForecastDTO[];
  reviewPeriodDays: number;
  /** Days since the first sale of any product in the business. */
  daysOfHistory: number;
  dismissedCount: number;
}

export function computeSuggestedQuantity(input: {
  avgDailySales: number;
  leadTimeDays: number;
  reviewPeriodDays: number;
  onHand: number;
  onOrder: number;
}): number {
  const raw =
    input.avgDailySales * (input.leadTimeDays + input.reviewPeriodDays) -
    input.onHand -
    input.onOrder;
  return Math.max(0, Math.ceil(raw));
}

/**
 * Simple average: units sold in the window divided by the days in the window.
 * The window is the product's own sales history, capped at MAX_WINDOW_DAYS.
 * Below MIN_HISTORY_DAYS the product is flagged and no average is forecast.
 */
export function computeDemand(input: { daysOfHistory: number; unitsSold: number }): {
  insufficientHistory: boolean;
  windowDays: number;
  avgDailySales: number;
} {
  const insufficientHistory = input.daysOfHistory < MIN_HISTORY_DAYS;
  const windowDays = Math.min(MAX_WINDOW_DAYS, input.daysOfHistory);
  return {
    insufficientHistory,
    windowDays,
    avgDailySales: insufficientHistory
      ? 0
      : Number((input.unitsSold / windowDays).toFixed(4)),
  };
}

function readRestockSettings(raw: unknown): {
  reviewPeriodDays: number;
  leadTimeBufferDays: number;
} {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const reviewPeriod = Number(obj.reviewPeriodDays);
  const buffer = Number(obj.leadTimeBufferDays);
  return {
    reviewPeriodDays:
      Number.isFinite(reviewPeriod) && reviewPeriod > 0
        ? Math.floor(reviewPeriod)
        : DEFAULT_REVIEW_PERIOD_DAYS,
    leadTimeBufferDays:
      Number.isFinite(buffer) && buffer > 0 ? Math.floor(buffer) : DEFAULT_LEAD_TIME_DAYS,
  };
}

function wholeDaysBetween(from: Date, to: Date): number {
  return Math.max(0, Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY));
}

interface SalesHistoryRow {
  productId: string;
  firstSaleAt: Date;
  unitsSold: number;
}

function loadSalesHistory(businessId: string, now: Date): Promise<SalesHistoryRow[]> {
  const windowStart = new Date(now.getTime() - MAX_WINDOW_DAYS * MS_PER_DAY);
  // createdAt is a UTC "timestamp without time zone", so bounds are converted to
  // UTC explicitly rather than relying on the database session time zone.
  return prisma.$queryRaw<SalesHistoryRow[]>`
    SELECT soi."productId" AS "productId",
           MIN(so."createdAt") AS "firstSaleAt",
           COALESCE(
             SUM(soi."quantity") FILTER (
               WHERE so."createdAt" >= (${windowStart.toISOString()}::timestamptz AT TIME ZONE 'UTC')
             ), 0
           )::int AS "unitsSold"
    FROM "SalesOrderItem" soi
    JOIN "SalesOrder" so ON so."id" = soi."salesOrderId"
    WHERE soi."businessId" = ${businessId}
      AND so."businessId" = ${businessId}
      AND so."status" IN ('CONFIRMED', 'COMPLETED')
      AND so."createdAt" <= (${now.toISOString()}::timestamptz AT TIME ZONE 'UTC')
    GROUP BY soi."productId"
  `;
}

function buildReason(f: Omit<RestockForecastDTO, 'reason'>): string {
  if (f.insufficientHistory) {
    return `Insufficient history (${f.daysOfHistory} of ${MIN_HISTORY_DAYS} days recorded). On hand: ${f.onHand} ${f.unit} (reorder point ${f.reorderPoint}).`;
  }
  const average = `Avg ${f.avgDailySales.toFixed(2)}/day over ${f.windowDays}d`;
  if (f.onHand <= 0) {
    return `Out of stock. ${average}, ${f.onOrder} on order.`;
  }
  return `${average} (lead ${f.leadTimeDays}d + review ${f.reviewPeriodDays}d) minus ${f.onHand} on hand and ${f.onOrder} on order.`;
}

export async function buildBusinessForecast(
  businessId: string,
  now: Date = new Date()
): Promise<BusinessForecast> {
  const [settings, products, dismissals, sales, poItems] = await withDbReadRetry(() =>
    Promise.all([
      prisma.businessSetting.findUnique({
        where: { businessId },
        select: { restockSettings: true },
      }),
      prisma.product.findMany({
        where: { businessId, active: true },
        orderBy: { name: 'asc' },
        select: {
          id: true,
          sku: true,
          name: true,
          unit: true,
          costPrice: true,
          reorderPoint: true,
          deliveryTimeDays: true,
          stockLevels: {
            where: { location: { active: true } },
            select: { quantity: true },
          },
        },
      }),
      prisma.restockDismissal.findMany({
        where: { businessId },
        select: { productId: true },
      }),
      loadSalesHistory(businessId, now),
      prisma.purchaseOrderItem.findMany({
        where: {
          businessId,
          purchaseOrder: {
            status: { in: [POStatus.DRAFT, POStatus.ISSUED, POStatus.PARTIALLY_RECEIVED] },
          },
        },
        select: {
          productId: true,
          quantityOrdered: true,
          quantityReceived: true,
          purchaseOrder: {
            select: { id: true, poNumber: true, status: true, createdAt: true },
          },
        },
      }),
    ])
  );

  const { reviewPeriodDays, leadTimeBufferDays } = readRestockSettings(
    settings?.restockSettings
  );
  const dismissedIds = new Set(dismissals.map((d) => d.productId));
  const salesByProduct = new Map(sales.map((row) => [row.productId, row]));

  const onOrderMap = new Map<string, number>();
  const draftPoMap = new Map<string, { dto: ExistingDraftPoDTO; createdAt: Date }>();
  for (const item of poItems) {
    if (item.purchaseOrder.status === POStatus.DRAFT) {
      const existing = draftPoMap.get(item.productId);
      if (!existing || item.purchaseOrder.createdAt > existing.createdAt) {
        draftPoMap.set(item.productId, {
          dto: {
            id: item.purchaseOrder.id,
            poNumber: item.purchaseOrder.poNumber,
            poNo: item.purchaseOrder.poNumber,
          },
          createdAt: item.purchaseOrder.createdAt,
        });
      }
      continue;
    }
    const remaining = Math.max(0, item.quantityOrdered - item.quantityReceived);
    if (remaining > 0) {
      onOrderMap.set(item.productId, (onOrderMap.get(item.productId) ?? 0) + remaining);
    }
  }

  const items = products
    .filter((product) => !dismissedIds.has(product.id))
    .map((product): RestockForecastDTO => {
      const history = salesByProduct.get(product.id);
      const daysOfHistory = history ? wholeDaysBetween(history.firstSaleAt, now) : 0;
      const unitsSold = history?.unitsSold ?? 0;
      const { insufficientHistory, windowDays, avgDailySales } = computeDemand({
        daysOfHistory,
        unitsSold,
      });

      const onHand = product.stockLevels.reduce((sum, s) => sum + s.quantity, 0);
      const onOrder = onOrderMap.get(product.id) ?? 0;
      const leadTimeDays =
        product.deliveryTimeDays > 0 ? product.deliveryTimeDays : leadTimeBufferDays;
      const suggestedQty = insufficientHistory
        ? 0
        : computeSuggestedQuantity({
            avgDailySales,
            leadTimeDays,
            reviewPeriodDays,
            onHand,
            onOrder,
          });

      const figures = {
        id: product.id,
        productId: product.id,
        sku: product.sku,
        productName: product.name,
        unit: product.unit,
        costPrice: product.costPrice.toFixed(2),
        reorderPoint: product.reorderPoint,
        onHand,
        onOrder,
        leadTimeDays,
        reviewPeriodDays,
        firstSaleAt: history?.firstSaleAt.toISOString() ?? null,
        unitsSold,
        windowDays,
        avgDailySales,
        forecastDemand: Number((avgDailySales * (leadTimeDays + reviewPeriodDays)).toFixed(2)),
        daysOfHistory,
        insufficientHistory,
        suggestedQty,
        needsAttention: suggestedQty > 0 || onHand <= product.reorderPoint,
        existingDraftPo: draftPoMap.get(product.id)?.dto ?? null,
      };
      return { ...figures, reason: buildReason(figures) };
    });

  const firstSaleTimes = sales.map((row) => row.firstSaleAt.getTime());
  const daysOfHistory = firstSaleTimes.length
    ? wholeDaysBetween(new Date(firstSaleTimes.reduce((a, b) => Math.min(a, b))), now)
    : 0;

  return { items, reviewPeriodDays, daysOfHistory, dismissedCount: dismissedIds.size };
}
