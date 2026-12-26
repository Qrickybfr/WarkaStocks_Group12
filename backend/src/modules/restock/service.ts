import { POStatus } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { nextNumber } from '../../shared/numbering';
import type {
  ApproveSuggestionInput,
  DismissSuggestionInput,
  ExistingDraftPoDTO,
  RestockDismissalDTO,
  RestockDismissalsResponseDTO,
  RestockSuggestionDTO,
  RestockSuggestionsResponseDTO,
} from './schema';

const MIN_HISTORY_DAYS = 28;
const MAX_WINDOW_DAYS = 56;
const DEFAULT_REVIEW_PERIOD_DAYS = 7;
const DEFAULT_LEAD_TIME_DAYS = 7;
const MS_PER_DAY = 86_400_000;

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

function readRestockSettings(raw: unknown): {
  reviewPeriodDays: number;
  leadTimeBufferDays: number;
} {
  if (!raw || typeof raw !== 'object') {
    return {
      reviewPeriodDays: DEFAULT_REVIEW_PERIOD_DAYS,
      leadTimeBufferDays: DEFAULT_LEAD_TIME_DAYS,
    };
  }
  const obj = raw as Record<string, unknown>;
  const reviewPeriod = Number(obj.reviewPeriodDays);
  const buffer = Number(obj.leadTimeBufferDays);
  return {
    reviewPeriodDays:
      Number.isFinite(reviewPeriod) && reviewPeriod > 0
        ? Math.floor(reviewPeriod)
        : DEFAULT_REVIEW_PERIOD_DAYS,
    leadTimeBufferDays:
      Number.isFinite(buffer) && buffer > 0
        ? Math.floor(buffer)
        : DEFAULT_LEAD_TIME_DAYS,
  };
}

export async function getRestockSuggestions(
  ctx: TenantCtx,
  now: Date = new Date()
): Promise<RestockSuggestionsResponseDTO> {
  const [settings, products, dismissals, earliestOrder, poItems] = await withDbReadRetry(() =>
    Promise.all([
      prisma.businessSetting.findUnique({
        where: { businessId: ctx.businessId },
        select: { restockSettings: true },
      }),
      prisma.product.findMany({
        where: { businessId: ctx.businessId, active: true },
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
        where: { businessId: ctx.businessId },
        select: { productId: true },
      }),
      prisma.salesOrder.findFirst({
        where: {
          businessId: ctx.businessId,
          status: { in: ['CONFIRMED', 'COMPLETED'] },
        },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
      prisma.purchaseOrderItem.findMany({
        where: {
          businessId: ctx.businessId,
          purchaseOrder: {
            status: { in: [POStatus.DRAFT, POStatus.ISSUED, POStatus.PARTIALLY_RECEIVED] },
          },
        },
        select: {
          productId: true,
          quantityOrdered: true,
          quantityReceived: true,
          purchaseOrder: {
            select: {
              id: true,
              poNumber: true,
              status: true,
              createdAt: true,
            },
          },
        },
      }),
    ])
  );

  const { reviewPeriodDays, leadTimeBufferDays } = readRestockSettings(
    settings?.restockSettings
  );
  const dismissedIds = new Set(dismissals.map((d) => d.productId));

  const daysOfHistory = earliestOrder
    ? Math.max(0, Math.floor((now.getTime() - earliestOrder.createdAt.getTime()) / MS_PER_DAY))
    : 0;
  const insufficientHistory = daysOfHistory < MIN_HISTORY_DAYS;
  const windowDays = insufficientHistory
    ? Math.max(1, daysOfHistory)
    : Math.min(MAX_WINDOW_DAYS, daysOfHistory);
  const windowStart =
    !insufficientHistory && earliestOrder && daysOfHistory <= MAX_WINDOW_DAYS
      ? earliestOrder.createdAt
      : new Date(now.getTime() - windowDays * MS_PER_DAY);

  const salesGroups = await withDbReadRetry(() =>
    prisma.salesOrderItem.groupBy({
      by: ['productId'],
      where: {
        businessId: ctx.businessId,
        salesOrder: {
          status: { in: ['CONFIRMED', 'COMPLETED'] },
          createdAt: { gte: windowStart, lte: now },
        },
      },
      _sum: { quantity: true },
    })
  );

  const soldMap = new Map<string, number>();
  for (const row of salesGroups) {
    soldMap.set(row.productId, Number(row._sum.quantity ?? 0));
  }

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

  const items: RestockSuggestionDTO[] = [];
  for (const product of products) {
    if (dismissedIds.has(product.id)) continue;

    const onHand = product.stockLevels.reduce((sum, s) => sum + s.quantity, 0);
    const onOrder = onOrderMap.get(product.id) ?? 0;
    const leadTimeDays =
      product.deliveryTimeDays > 0 ? product.deliveryTimeDays : leadTimeBufferDays;
    const unitsSold = soldMap.get(product.id) ?? 0;
    const avgDailySales =
      !insufficientHistory && windowDays > 0
        ? Number((unitsSold / windowDays).toFixed(4))
        : 0;

    const suggestedQty = insufficientHistory
      ? 0
      : computeSuggestedQuantity({
          avgDailySales,
          leadTimeDays,
          reviewPeriodDays,
          onHand,
          onOrder,
        });

    const isLowStock = onHand <= product.reorderPoint;
    if (suggestedQty <= 0 && !isLowStock) continue;

    let reason: string;
    if (insufficientHistory) {
      reason = `Insufficient history (${daysOfHistory} of ${MIN_HISTORY_DAYS} days recorded). On hand: ${onHand} ${product.unit} (reorder point ${product.reorderPoint}).`;
    } else if (onHand <= 0) {
      reason = `Out of stock. Avg ${avgDailySales.toFixed(2)}/day over ${windowDays}d, ${onOrder} on order.`;
    } else {
      reason = `Avg ${avgDailySales.toFixed(2)}/day over ${windowDays}d (lead ${leadTimeDays}d + review ${reviewPeriodDays}d) minus ${onHand} on hand and ${onOrder} on order.`;
    }

    items.push({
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
      avgDailySales,
      daysOfHistory,
      insufficientHistory,
      suggestedQty,
      reason,
      status: 'OPEN',
      existingDraftPo: draftPoMap.get(product.id)?.dto ?? null,
    });
  }

  return {
    items,
    reviewPeriodDays,
    daysOfHistory,
    insufficientHistory,
    dismissedCount: dismissedIds.size,
  };
}

export async function dismissRestockSuggestion(
  ctx: TenantCtx,
  productId: string,
  input: DismissSuggestionInput
) {
  const product = await prisma.product.findFirst({
    where: { id: productId, businessId: ctx.businessId },
    select: { id: true },
  });
  if (!product) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }

  return prisma.$transaction(async (tx) => {
    const dismissal = await tx.restockDismissal.upsert({
      where: {
        businessId_productId: {
          businessId: ctx.businessId,
          productId,
        },
      },
      create: {
        businessId: ctx.businessId,
        productId,
        reason: input.reason,
        dismissedBy: ctx.userId,
      },
      update: {
        reason: input.reason,
        dismissedBy: ctx.userId,
        dismissedAt: new Date(),
      },
      select: {
        id: true,
        productId: true,
        reason: true,
        dismissedAt: true,
      },
    });

    await writeAudit(ctx, 'restock.dismiss', 'RestockDismissal', dismissal.id, tx);

    return {
      ...dismissal,
      dismissedAt: dismissal.dismissedAt.toISOString(),
    };
  });
}

export async function listDismissedRestockSuggestions(
  ctx: TenantCtx
): Promise<RestockDismissalsResponseDTO> {
  const rows = await withDbReadRetry(() =>
    prisma.restockDismissal.findMany({
      where: { businessId: ctx.businessId },
      orderBy: [{ dismissedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        productId: true,
        reason: true,
        dismissedBy: true,
        dismissedAt: true,
        product: { select: { sku: true, name: true } },
        user: { select: { name: true } },
      },
    })
  );

  const items: RestockDismissalDTO[] = rows.map((row) => ({
    id: row.id,
    productId: row.productId,
    sku: row.product.sku,
    productName: row.product.name,
    reason: row.reason,
    dismissedBy: row.dismissedBy,
    dismissedByName: row.user.name,
    dismissedAt: row.dismissedAt.toISOString(),
  }));

  return { items };
}

export async function restoreRestockSuggestion(
  ctx: TenantCtx,
  productId: string
): Promise<{ productId: string; restored: boolean }> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.restockDismissal.findUnique({
      where: {
        businessId_productId: {
          businessId: ctx.businessId,
          productId,
        },
      },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError(
        ERROR_CODES.NOT_FOUND,
        404,
        'Dismissed restock suggestion not found'
      );
    }

    await tx.restockDismissal.delete({ where: { id: existing.id } });
    await writeAudit(ctx, 'restock.restore', 'RestockDismissal', existing.id, tx);

    return { productId, restored: true };
  });
}

export async function approveRestockSuggestion(
  ctx: TenantCtx,
  productId: string,
  input: ApproveSuggestionInput
) {
  const [product, supplier] = await Promise.all([
    prisma.product.findFirst({
      where: { id: productId, businessId: ctx.businessId, active: true },
      select: { id: true, sku: true, name: true, costPrice: true },
    }),
    prisma.supplier.findFirst({
      where: { id: input.supplierId, businessId: ctx.businessId },
      select: { id: true, name: true },
    }),
  ]);

  if (!product) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }
  if (!supplier) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Supplier not found');
  }

  let locationId: string | null = input.locationId ?? null;
  if (locationId) {
    const loc = await prisma.location.findFirst({
      where: { id: locationId, businessId: ctx.businessId, active: true },
      select: { id: true },
    });
    if (!loc) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Active location not found');
    }
  } else {
    const firstLoc = await prisma.location.findFirst({
      where: { businessId: ctx.businessId, active: true },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    locationId = firstLoc?.id ?? null;
  }

  const quantity = input.quantity;
  let resolvedQty = quantity;
  if (!resolvedQty) {
    const suggestions = await getRestockSuggestions(ctx);
    const match = suggestions.items.find((i) => i.productId === productId);
    resolvedQty = match && match.suggestedQty > 0 ? match.suggestedQty : 0;
  }
  if (resolvedQty <= 0) {
    throw new AppError(
      ERROR_CODES.VALIDATION_FAILED,
      400,
      'Quantity is required when no positive restock quantity is calculated'
    );
  }

  return prisma.$transaction(async (tx) => {
    const lockKey = `restock_approve:${ctx.businessId}:${productId}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const existingDraft = await tx.purchaseOrder.findFirst({
      where: {
        businessId: ctx.businessId,
        status: POStatus.DRAFT,
        items: { some: { productId } },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        poNumber: true,
        status: true,
      },
    });

    if (existingDraft) {
      throw new AppError(
        ERROR_CODES.DRAFT_PO_EXISTS,
        409,
        `A draft purchase order (${existingDraft.poNumber}) already exists for this product.`,
        {
          purchaseOrderId: existingDraft.id,
          poNumber: existingDraft.poNumber,
          poNo: existingDraft.poNumber,
          status: existingDraft.status,
        }
      );
    }

    const poNumber = await nextNumber(tx, ctx.businessId, 'PO', 'PO');
    const po = await tx.purchaseOrder.create({
      data: {
        businessId: ctx.businessId,
        poNumber,
        supplierId: supplier.id,
        locationId,
        status: POStatus.DRAFT,
        items: {
          create: {
            businessId: ctx.businessId,
            productId: product.id,
            quantityOrdered: resolvedQty,
            quantityReceived: 0,
            unitCost: product.costPrice,
          },
        },
      },
      select: {
        id: true,
        poNumber: true,
        supplierId: true,
        locationId: true,
        status: true,
        createdAt: true,
        items: {
          select: {
            id: true,
            productId: true,
            quantityOrdered: true,
            quantityReceived: true,
            unitCost: true,
          },
        },
      },
    });

    await writeAudit(ctx, 'restock.approve', 'PurchaseOrder', po.id, tx);

    const total = po.items.reduce(
      (sum, item) => sum + Number(item.unitCost) * item.quantityOrdered,
      0
    );

    return {
      id: po.id,
      poNumber: po.poNumber,
      poNo: po.poNumber,
      supplierId: po.supplierId,
      supplierName: supplier.name,
      locationId: po.locationId,
      status: po.status,
      total: total.toFixed(2),
      createdAt: po.createdAt.toISOString(),
      items: po.items.map((item) => ({
        ...item,
        productSku: product.sku,
        productName: product.name,
        unitCost: item.unitCost.toFixed(2),
        lineTotal: (Number(item.unitCost) * item.quantityOrdered).toFixed(2),
      })),
    };
  });
}
