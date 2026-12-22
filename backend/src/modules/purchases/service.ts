import { POStatus, Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { nextNumber } from '../../shared/numbering';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type {
  CreatePurchaseOrderInput,
  PurchaseOrderDTO,
  ReceivePurchaseOrderInput,
  UpdatePurchaseOrderInput,
} from './schema';

const PO_TRANSITIONS: Record<'issue' | 'receive' | 'cancel', readonly POStatus[]> = {
  issue: ['DRAFT'],
  receive: ['ISSUED', 'PARTIALLY_RECEIVED'],
  cancel: ['DRAFT', 'ISSUED'],
};

const poSelect = {
  id: true,
  poNumber: true,
  supplierId: true,
  status: true,
  expectedDate: true,
  createdAt: true,
  updatedAt: true,
  supplier: {
    select: { name: true },
  },
  items: {
    orderBy: { id: 'asc' as const },
    select: {
      id: true,
      productId: true,
      quantityOrdered: true,
      quantityReceived: true,
      unitCost: true,
      product: {
        select: { sku: true, name: true },
      },
    },
  },
};

type SelectedPO = Prisma.PurchaseOrderGetPayload<{ select: typeof poSelect }>;

function toDTO(po: SelectedPO): PurchaseOrderDTO {
  let total = new Prisma.Decimal(0);

  const items = po.items.map((item) => {
    const lineTotal = item.unitCost.mul(item.quantityOrdered);
    total = total.add(lineTotal);
    return {
      id: item.id,
      productId: item.productId,
      productSku: item.product.sku,
      productName: item.product.name,
      quantityOrdered: item.quantityOrdered,
      quantityReceived: item.quantityReceived,
      unitCost: item.unitCost.toFixed(2),
      lineTotal: lineTotal.toFixed(2),
    };
  });

  const expectedDate = po.expectedDate ? po.expectedDate.toISOString() : null;
  return {
    id: po.id,
    poNumber: po.poNumber,
    poNo: po.poNumber,
    supplierId: po.supplierId,
    supplierName: po.supplier.name,
    status: po.status,
    expectedDate,
    expectedAt: expectedDate,
    receivedAt: po.status === 'RECEIVED' ? po.updatedAt.toISOString() : null,
    total: total.toFixed(2),
    createdAt: po.createdAt.toISOString(),
    updatedAt: po.updatedAt.toISOString(),
    items,
  };
}

async function verifySupplierAndProducts(
  ctx: TenantCtx,
  supplierId: string | undefined,
  productIds: string[]
): Promise<void> {
  const uniqueProductIds = [...new Set(productIds)];

  const [supplier, products] = await Promise.all([
    supplierId
      ? prisma.supplier.findFirst({
          where: { id: supplierId, businessId: ctx.businessId },
          select: { id: true },
        })
      : Promise.resolve({ id: 'skip' }),
    uniqueProductIds.length > 0
      ? prisma.product.findMany({
          where: { id: { in: uniqueProductIds }, businessId: ctx.businessId },
          select: { id: true },
        })
      : Promise.resolve([]),
  ]);

  if (supplierId && !supplier) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Supplier not found');
  }

  if (uniqueProductIds.length > 0 && products.length !== uniqueProductIds.length) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }
}

export async function createPurchaseOrder(
  ctx: TenantCtx,
  input: CreatePurchaseOrderInput
): Promise<PurchaseOrderDTO> {
  await verifySupplierAndProducts(
    ctx,
    input.supplierId,
    input.items.map((i) => i.productId)
  );

  const created = await prisma.$transaction(async (tx) => {
    const poNumber = await nextNumber(tx, ctx.businessId, 'purchase_order', 'PO', 6);

    const po = await tx.purchaseOrder.create({
      data: {
        businessId: ctx.businessId,
        poNumber,
        supplierId: input.supplierId,
        status: 'DRAFT',
        expectedDate: input.expectedDate ? new Date(input.expectedDate) : null,
        items: {
          create: input.items.map((item) => ({
            businessId: ctx.businessId,
            productId: item.productId,
            quantityOrdered: item.quantity,
            quantityReceived: 0,
            unitCost: new Prisma.Decimal(item.unitCost),
          })),
        },
      },
      select: poSelect,
    });

    await writeAudit(ctx, 'CREATE_PO', 'PurchaseOrder', po.id, tx);
    return po;
  });

  return toDTO(created);
}

export async function listPurchaseOrders(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);
  const status =
    typeof query.status === 'string' && query.status ? (query.status as POStatus) : undefined;
  const supplierId =
    typeof query.supplierId === 'string' && query.supplierId.trim()
      ? query.supplierId.trim()
      : undefined;

  const where: Prisma.PurchaseOrderWhereInput = {
    businessId: ctx.businessId,
    ...(status ? { status } : {}),
    ...(supplierId ? { supplierId } : {}),
  };

  const [orders, total] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
      select: poSelect,
    }),
    prisma.purchaseOrder.count({ where }),
  ]);

  return paginatedResponse(orders.map(toDTO), page, pageSize, total);
}

export async function getPurchaseOrderById(
  ctx: TenantCtx,
  id: string
): Promise<PurchaseOrderDTO> {
  const po = await prisma.purchaseOrder.findFirst({
    where: { id, businessId: ctx.businessId },
    select: poSelect,
  });

  if (!po) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Purchase order not found');
  }

  return toDTO(po);
}

export async function updatePurchaseOrder(
  ctx: TenantCtx,
  id: string,
  input: UpdatePurchaseOrderInput
): Promise<PurchaseOrderDTO> {
  await verifySupplierAndProducts(
    ctx,
    input.supplierId,
    input.items ? input.items.map((i) => i.productId) : []
  );

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.purchaseOrder.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true, status: true },
    });

    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Purchase order not found');
    }

    if (existing.status !== 'DRAFT') {
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Only DRAFT purchase orders can be edited'
      );
    }

    if (input.items) {
      await tx.purchaseOrderItem.deleteMany({
        where: { purchaseOrderId: id, businessId: ctx.businessId },
      });
    }

    return tx.purchaseOrder.update({
      where: { id },
      data: {
        ...(input.supplierId !== undefined ? { supplierId: input.supplierId } : {}),
        ...(input.expectedDate !== undefined
          ? { expectedDate: input.expectedDate ? new Date(input.expectedDate) : null }
          : {}),
        ...(input.items
          ? {
              items: {
                create: input.items.map((item) => ({
                  businessId: ctx.businessId,
                  productId: item.productId,
                  quantityOrdered: item.quantity,
                  quantityReceived: 0,
                  unitCost: new Prisma.Decimal(item.unitCost),
                })),
              },
            }
          : {}),
      },
      select: poSelect,
    });
  });

  return toDTO(updated);
}

export async function issuePurchaseOrder(
  ctx: TenantCtx,
  id: string
): Promise<PurchaseOrderDTO> {
  const issued = await prisma.$transaction(async (tx) => {
    const updated = await tx.purchaseOrder.updateMany({
      where: {
        id,
        businessId: ctx.businessId,
        status: { in: [...PO_TRANSITIONS.issue] },
      },
      data: { status: 'ISSUED' },
    });

    if (updated.count === 0) {
      const exists = await tx.purchaseOrder.findFirst({
        where: { id, businessId: ctx.businessId },
        select: { id: true },
      });

      if (!exists) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Purchase order not found');
      }

      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Only DRAFT purchase orders can be issued'
      );
    }

    await writeAudit(ctx, 'ISSUE_PO', 'PurchaseOrder', id, tx);

    return tx.purchaseOrder.findFirstOrThrow({
      where: { id, businessId: ctx.businessId },
      select: poSelect,
    });
  });

  return toDTO(issued);
}

export async function receivePurchaseOrder(
  ctx: TenantCtx,
  id: string,
  input: ReceivePurchaseOrderInput
): Promise<PurchaseOrderDTO> {
  const location = await prisma.location.findFirst({
    where: { id: input.locationId, businessId: ctx.businessId },
    select: { id: true },
  });

  if (!location) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
  }

  const sortedItems = [...input.items].sort((a, b) => a.itemId.localeCompare(b.itemId));
  const itemIds = sortedItems.map((i) => i.itemId);

  const receivedPO = await prisma.$transaction(async (tx) => {
    const poRows = await tx.$queryRaw<
      Array<{ id: string; poNumber: string; status: POStatus }>
    >`
      SELECT "id", "poNumber", "status"
      FROM "PurchaseOrder"
      WHERE "id" = ${id} AND "businessId" = ${ctx.businessId}
      FOR UPDATE
    `;

    if (poRows.length === 0) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Purchase order not found');
    }

    const po = poRows[0];
    if (!PO_TRANSITIONS.receive.includes(po.status)) {
      throw new AppError(
        ERROR_CODES.PO_NOT_RECEIVABLE,
        409,
        'Purchase order cannot be received in its current status'
      );
    }

    const validItems = await tx.purchaseOrderItem.findMany({
      where: {
        id: { in: itemIds },
        purchaseOrderId: id,
        businessId: ctx.businessId,
      },
      select: { id: true },
    });

    if (validItems.length !== itemIds.length) {
      throw new AppError(
        ERROR_CODES.NOT_FOUND,
        404,
        'Purchase order item not found'
      );
    }

    const stockIncrements = new Map<string, number>();

    for (const item of sortedItems) {
      const updated = await tx.$queryRaw<Array<{ productId: string }>>`
        UPDATE "PurchaseOrderItem"
        SET "quantityReceived" = "quantityReceived" + ${item.quantity}
        WHERE "id" = ${item.itemId}
          AND "purchaseOrderId" = ${id}
          AND "businessId" = ${ctx.businessId}
          AND "quantityReceived" + ${item.quantity} <= "quantityOrdered"
        RETURNING "productId"
      `;

      if (updated.length === 0) {
        throw new AppError(
          ERROR_CODES.RECEIVED_EXCEEDS_ORDERED,
          409,
          'Received quantity exceeds ordered quantity'
        );
      }

      const productId = updated[0].productId;
      stockIncrements.set(productId, (stockIncrements.get(productId) ?? 0) + item.quantity);
    }

    const sortedProductIds = [...stockIncrements.keys()].sort();
    for (const productId of sortedProductIds) {
      const qty = stockIncrements.get(productId)!;
      await tx.$executeRaw`
        INSERT INTO "StockLevel" ("id", "businessId", "productId", "locationId", "quantity", "updatedAt")
        VALUES (gen_random_uuid()::text, ${ctx.businessId}, ${productId}, ${input.locationId}, ${qty}, NOW())
        ON CONFLICT ("productId", "locationId")
        DO UPDATE SET "quantity" = "StockLevel"."quantity" + ${qty}, "updatedAt" = NOW()
      `;
    }

    await tx.stockMovement.createMany({
      data: sortedProductIds.map((productId) => ({
        businessId: ctx.businessId,
        productId,
        locationId: input.locationId,
        type: 'RECEIPT',
        amount: stockIncrements.get(productId)!,
        reason: `PO ${po.poNumber}`,
        userId: ctx.userId,
      })),
    });

    const allItems = await tx.purchaseOrderItem.findMany({
      where: { purchaseOrderId: id, businessId: ctx.businessId },
      select: { quantityOrdered: true, quantityReceived: true },
    });

    const allReceived = allItems.every((i) => i.quantityReceived >= i.quantityOrdered);
    const nextStatus: POStatus = allReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED';

    await tx.purchaseOrder.update({
      where: { id },
      data: { status: nextStatus },
    });

    await writeAudit(ctx, 'RECEIVE_PO', 'PurchaseOrder', id, tx);

    return tx.purchaseOrder.findFirstOrThrow({
      where: { id, businessId: ctx.businessId },
      select: poSelect,
    });
  });

  return toDTO(receivedPO);
}

export async function cancelPurchaseOrder(
  ctx: TenantCtx,
  id: string
): Promise<PurchaseOrderDTO> {
  const cancelled = await prisma.$transaction(async (tx) => {
    const poRows = await tx.$queryRaw<Array<{ id: string; status: POStatus }>>`
      SELECT "id", "status"
      FROM "PurchaseOrder"
      WHERE "id" = ${id} AND "businessId" = ${ctx.businessId}
      FOR UPDATE
    `;

    if (poRows.length === 0) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Purchase order not found');
    }

    const po = poRows[0];
    if (!PO_TRANSITIONS.cancel.includes(po.status)) {
      throw new AppError(
        ERROR_CODES.PO_NOT_CANCELLABLE,
        409,
        'Purchase order cannot be cancelled in its current status'
      );
    }

    const receivedItem = await tx.purchaseOrderItem.findFirst({
      where: {
        purchaseOrderId: id,
        businessId: ctx.businessId,
        quantityReceived: { gt: 0 },
      },
      select: { id: true },
    });

    if (receivedItem) {
      throw new AppError(
        ERROR_CODES.PO_NOT_CANCELLABLE,
        409,
        'Cannot cancel a purchase order that has received items'
      );
    }

    await tx.purchaseOrder.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });

    await writeAudit(ctx, 'CANCEL_PO', 'PurchaseOrder', id, tx);

    return tx.purchaseOrder.findFirstOrThrow({
      where: { id, businessId: ctx.businessId },
      select: poSelect,
    });
  });

  return toDTO(cancelled);
}

