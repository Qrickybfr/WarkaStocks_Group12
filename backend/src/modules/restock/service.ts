import { POStatus } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { nextNumber } from '../../shared/numbering';
import { buildBusinessForecast, MIN_HISTORY_DAYS } from './forecast';
import type {
  ApproveSuggestionInput,
  DismissSuggestionInput,
  RestockDismissalDTO,
  RestockDismissalsResponseDTO,
  RestockSuggestionsResponseDTO,
} from './schema';

export async function getRestockSuggestions(
  ctx: TenantCtx,
  now: Date = new Date()
): Promise<RestockSuggestionsResponseDTO> {
  const forecast = await buildBusinessForecast(ctx.businessId, now);

  return {
    items: forecast.items
      .filter((item) => item.needsAttention)
      .map((item) => ({ ...item, status: 'OPEN' as const })),
    reviewPeriodDays: forecast.reviewPeriodDays,
    daysOfHistory: forecast.daysOfHistory,
    insufficientHistory: forecast.daysOfHistory < MIN_HISTORY_DAYS,
    dismissedCount: forecast.dismissedCount,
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

    const poNumber = await nextNumber(tx, ctx.businessId, 'purchase_order', 'PO');
    const po = await tx.purchaseOrder.create({
      data: {
        businessId: ctx.businessId,
        poNumber,
        supplierId: supplier.id,
        locationId,
        status: POStatus.DRAFT,
        createdBy: ctx.userId,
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
