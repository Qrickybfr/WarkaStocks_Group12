import { type OrderStatus, Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { nextNumber } from '../../shared/numbering';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { CreateOrderInput, OrderDTO, UpdateOrderInput } from './schema';

type DbClient = Prisma.TransactionClient | typeof prisma;

const orderSelect = {
  id: true,
  orderNumber: true,
  status: true,
  total: true,
  customerId: true,
  locationId: true,
  createdBy: true,
  confirmedAt: true,
  completedAt: true,
  cancelledAt: true,
  createdAt: true,
  updatedAt: true,
  customer: {
    select: { id: true, name: true, phone: true, email: true, address: true },
  },
  location: { select: { name: true } },
  creator: { select: { name: true } },
  items: {
    orderBy: { productId: 'asc' as const },
    select: {
      id: true,
      productId: true,
      quantity: true,
      unitPrice: true,
      lineTotal: true,
      product: {
        select: { sku: true, name: true },
      },
    },
  },
};

type SelectedOrder = Prisma.SalesOrderGetPayload<{ select: typeof orderSelect }>;

function toDTO(order: SelectedOrder): OrderDTO {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    orderNo: order.orderNumber,
    status: order.status,
    total: order.total.toFixed(2),
    locationId: order.locationId,
    locationName: order.location?.name ?? null,
    customerId: order.customerId,
    customer: order.customer,
    createdBy: order.createdBy,
    createdByName: order.creator.name,
    confirmedAt: order.confirmedAt?.toISOString() ?? null,
    completedAt: order.completedAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productSku: item.product.sku,
      productName: item.product.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice.toFixed(2),
      lineTotal: item.lineTotal.toFixed(2),
    })),
  };
}

/** The branch a sales rep is tied to, or null when any branch is allowed. */
async function assignedBranchId(ctx: TenantCtx, db: DbClient = prisma): Promise<string | null> {
  if (ctx.role !== 'SALES_REP') return null;
  const user = await db.user.findUnique({
    where: { id: ctx.userId },
    select: { locationId: true },
  });
  return user?.locationId ?? null;
}

async function assertOrderLocation(
  ctx: TenantCtx,
  locationId: string,
  db: DbClient
): Promise<void> {
  const location = await db.location.findFirst({
    where: { id: locationId, businessId: ctx.businessId },
    select: { active: true },
  });
  if (!location) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
  }
  if (!location.active) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Location is not active');
  }

  const branchId = await assignedBranchId(ctx, db);
  if (branchId && branchId !== locationId) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      403,
      'You can only create orders in your assigned branch'
    );
  }
}

async function assertCustomer(ctx: TenantCtx, customerId: string, db: DbClient): Promise<void> {
  const customer = await db.customer.findFirst({
    where: { id: customerId, businessId: ctx.businessId },
    select: { id: true },
  });
  if (!customer) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Customer not found');
  }
}

interface PricedItem {
  productId: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}

/** Prices every line from the product catalogue, in productId order. */
async function priceItems(
  ctx: TenantCtx,
  items: CreateOrderInput['items'],
  db: DbClient
): Promise<{ items: PricedItem[]; total: Prisma.Decimal }> {
  const sorted = [...items].sort((a, b) => a.productId.localeCompare(b.productId));
  const products = await db.product.findMany({
    where: { id: { in: sorted.map((i) => i.productId) }, businessId: ctx.businessId },
    select: { id: true, price: true, active: true },
  });

  if (products.length !== sorted.length) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }
  if (products.some((p) => !p.active)) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Product is not active');
  }

  const priceById = new Map(products.map((p) => [p.id, p.price]));
  let total = new Prisma.Decimal(0);
  const priced = sorted.map(({ productId, quantity }) => {
    const unitPrice = priceById.get(productId)!;
    const lineTotal = unitPrice.mul(quantity);
    total = total.add(lineTotal);
    return { productId, quantity, unitPrice, lineTotal };
  });
  return { items: priced, total };
}

/**
 * Takes each item out of stock, or throws without selling anything. Items must
 * be sorted by productId so that concurrent orders lock rows in the same order.
 */
async function takeStock(
  ctx: TenantCtx,
  locationId: string,
  items: Array<{ productId: string; quantity: number }>,
  tx: Prisma.TransactionClient
): Promise<void> {
  for (const item of items) {
    const updated = await tx.$queryRaw<Array<{ quantity: number }>>`
      UPDATE "StockLevel"
      SET "quantity" = "quantity" - ${item.quantity}, "updatedAt" = NOW()
      WHERE "businessId" = ${ctx.businessId}
        AND "productId" = ${item.productId}
        AND "locationId" = ${locationId}
        AND "quantity" >= ${item.quantity}
      RETURNING "quantity"
    `;

    if (updated.length === 0) {
      const current = await tx.stockLevel.findUnique({
        where: { productId_locationId: { productId: item.productId, locationId } },
        select: { quantity: true },
      });
      throw new AppError(
        ERROR_CODES.INSUFFICIENT_STOCK,
        409,
        'Insufficient stock for one or more items',
        [
          {
            productId: item.productId,
            available: current?.quantity ?? 0,
            requested: item.quantity,
          },
        ]
      );
    }
  }
}

async function recordSale(
  ctx: TenantCtx,
  order: { orderNumber: string; locationId: string },
  items: Array<{ productId: string; quantity: number }>,
  tx: Prisma.TransactionClient
): Promise<void> {
  await tx.stockMovement.createMany({
    data: items.map((item) => ({
      businessId: ctx.businessId,
      productId: item.productId,
      locationId: order.locationId,
      type: 'SALE' as const,
      amount: -item.quantity,
      reason: `Order ${order.orderNumber}`,
      userId: ctx.userId,
    })),
  });
}

/**
 * Creates an order. A CONFIRMED order (the default) takes its stock at once; a
 * PENDING order is saved without touching stock and can still be edited.
 */
export async function createOrder(
  ctx: TenantCtx,
  input: CreateOrderInput,
  externalTx?: Prisma.TransactionClient
): Promise<OrderDTO> {
  const db: DbClient = externalTx ?? prisma;
  const isPending = input.status === 'PENDING';

  await assertOrderLocation(ctx, input.locationId, db);
  if (input.customerId) await assertCustomer(ctx, input.customerId, db);
  const { items, total } = await priceItems(ctx, input.items, db);

  const runWork = async (tx: Prisma.TransactionClient) => {
    if (!isPending) await takeStock(ctx, input.locationId, items, tx);

    const orderNumber = await nextNumber(tx, ctx.businessId, 'sales_order', 'SO', 6);
    const order = await tx.salesOrder.create({
      data: {
        businessId: ctx.businessId,
        orderNumber,
        customerId: input.customerId ?? null,
        locationId: input.locationId,
        total,
        status: isPending ? 'PENDING' : 'CONFIRMED',
        confirmedAt: isPending ? null : new Date(),
        createdBy: ctx.userId,
        items: { create: items.map((item) => ({ businessId: ctx.businessId, ...item })) },
      },
      select: orderSelect,
    });

    if (!isPending) {
      await recordSale(ctx, { orderNumber, locationId: input.locationId }, items, tx);
    }
    await writeAudit(ctx, 'CREATE_ORDER', 'SalesOrder', order.id, tx, {
      status: order.status,
      total: total.toFixed(2),
    });
    return order;
  };

  return toDTO(externalTx ? await runWork(externalTx) : await prisma.$transaction(runWork));
}

export async function listOrders(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);
  const text = (value: unknown) =>
    typeof value === 'string' && value.trim() ? value.trim() : undefined;

  const status = text(query.status) as OrderStatus | undefined;
  const customerId = text(query.customerId);
  const requestedLocationId = text(query.locationId);
  const from = text(query.from);
  const to = text(query.to);

  const branchId = await withDbReadRetry(() => assignedBranchId(ctx));
  if (branchId && requestedLocationId && requestedLocationId !== branchId) {
    return paginatedResponse<OrderDTO>([], page, pageSize, 0);
  }
  const locationId = branchId ?? requestedLocationId;

  const where: Prisma.SalesOrderWhereInput = {
    businessId: ctx.businessId,
    ...(status ? { status } : {}),
    ...(customerId ? { customerId } : {}),
    ...(locationId ? { locationId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(to) } : {}),
          },
        }
      : {}),
  };

  const [orders, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.salesOrder.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: orderSelect,
      }),
      prisma.salesOrder.count({ where }),
    ])
  );

  return paginatedResponse(orders.map(toDTO), page, pageSize, total);
}

export async function getOrderById(ctx: TenantCtx, id: string): Promise<OrderDTO> {
  const [order, branchId] = await withDbReadRetry(() =>
    Promise.all([
      prisma.salesOrder.findFirst({
        where: { id, businessId: ctx.businessId },
        select: orderSelect,
      }),
      assignedBranchId(ctx),
    ])
  );

  if (!order || (branchId && order.locationId && order.locationId !== branchId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Order not found');
  }
  return toDTO(order);
}

/** Locks the order row for the rest of the transaction, so its status cannot change. */
async function lockOrder(ctx: TenantCtx, id: string, tx: Prisma.TransactionClient) {
  const rows = await tx.$queryRaw<
    Array<{ status: OrderStatus; orderNumber: string; locationId: string | null }>
  >`
    SELECT "status"::text AS "status", "orderNumber", "locationId"
    FROM "SalesOrder"
    WHERE "id" = ${id} AND "businessId" = ${ctx.businessId}
    FOR UPDATE
  `;
  const branchId = await assignedBranchId(ctx, tx);
  const order = rows[0];
  if (!order || (branchId && order.locationId && order.locationId !== branchId)) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Order not found');
  }
  return order;
}

export async function updateOrder(
  ctx: TenantCtx,
  id: string,
  input: UpdateOrderInput
): Promise<OrderDTO> {
  const updated = await prisma.$transaction(async (tx) => {
    const order = await lockOrder(ctx, id, tx);
    if (order.status !== 'PENDING') {
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Only PENDING orders can be edited'
      );
    }

    if (input.locationId) await assertOrderLocation(ctx, input.locationId, tx);
    if (input.customerId) await assertCustomer(ctx, input.customerId, tx);
    const priced = input.items ? await priceItems(ctx, input.items, tx) : null;

    if (priced) {
      await tx.salesOrderItem.deleteMany({
        where: { salesOrderId: id, businessId: ctx.businessId },
      });
    }

    const result = await tx.salesOrder.update({
      where: { id },
      data: {
        ...(input.customerId !== undefined ? { customerId: input.customerId } : {}),
        ...(input.locationId ? { locationId: input.locationId } : {}),
        ...(priced
          ? {
              total: priced.total,
              items: {
                create: priced.items.map((item) => ({ businessId: ctx.businessId, ...item })),
              },
            }
          : {}),
      },
      select: orderSelect,
    });

    await writeAudit(ctx, 'UPDATE_ORDER', 'SalesOrder', id, tx, {
      changed: Object.keys(input),
      total: result.total.toFixed(2),
    });
    return result;
  });

  return toDTO(updated);
}

export async function confirmOrder(ctx: TenantCtx, id: string): Promise<OrderDTO> {
  const confirmed = await prisma.$transaction(async (tx) => {
    const order = await lockOrder(ctx, id, tx);
    if (order.status !== 'PENDING') {
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Only PENDING orders can be confirmed'
      );
    }
    if (!order.locationId) {
      throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Choose a branch for this order first');
    }
    await assertOrderLocation(ctx, order.locationId, tx);

    const items = await tx.salesOrderItem.findMany({
      where: { salesOrderId: id, businessId: ctx.businessId },
      orderBy: { productId: 'asc' },
      select: { productId: true, quantity: true, product: { select: { active: true } } },
    });
    if (items.some((item) => !item.product.active)) {
      throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Product is not active');
    }

    await takeStock(ctx, order.locationId, items, tx);
    await recordSale(
      ctx,
      { orderNumber: order.orderNumber, locationId: order.locationId },
      items,
      tx
    );
    await writeAudit(ctx, 'CONFIRM_ORDER', 'SalesOrder', id, tx, {
      from: 'PENDING',
      to: 'CONFIRMED',
    });

    return tx.salesOrder.update({
      where: { id },
      data: { status: 'CONFIRMED', confirmedAt: new Date() },
      select: orderSelect,
    });
  });

  return toDTO(confirmed);
}

export async function completeOrder(ctx: TenantCtx, id: string): Promise<OrderDTO> {
  const completed = await prisma.$transaction(async (tx) => {
    const order = await lockOrder(ctx, id, tx);
    if (order.status !== 'CONFIRMED') {
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Only CONFIRMED orders can be completed'
      );
    }

    await writeAudit(ctx, 'COMPLETE_ORDER', 'SalesOrder', id, tx, {
      from: 'CONFIRMED',
      to: 'COMPLETED',
    });

    return tx.salesOrder.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: new Date() },
      select: orderSelect,
    });
  });

  return toDTO(completed);
}

export async function cancelOrder(ctx: TenantCtx, id: string): Promise<OrderDTO> {
  const cancelled = await prisma.$transaction(async (tx) => {
    const order = await lockOrder(ctx, id, tx);
    if (order.status !== 'PENDING' && order.status !== 'CONFIRMED') {
      throw new AppError(
        ERROR_CODES.ORDER_NOT_CANCELLABLE,
        409,
        'Order cannot be cancelled in its current status'
      );
    }

    const result = await tx.salesOrder.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: new Date() },
      select: orderSelect,
    });

    // A PENDING order never took stock, so there is nothing to give back.
    const { locationId } = order;
    if (order.status === 'CONFIRMED' && locationId) {
      const items = [...result.items].sort((a, b) => a.productId.localeCompare(b.productId));
      for (const item of items) {
        await tx.$executeRaw`
          UPDATE "StockLevel"
          SET "quantity" = "quantity" + ${item.quantity}, "updatedAt" = NOW()
          WHERE "businessId" = ${ctx.businessId}
            AND "productId" = ${item.productId}
            AND "locationId" = ${locationId}
        `;
      }

      await tx.stockMovement.createMany({
        data: items.map((item) => ({
          businessId: ctx.businessId,
          productId: item.productId,
          locationId,
          type: 'SALE_CANCEL' as const,
          amount: item.quantity,
          reason: `Cancel order ${order.orderNumber}`,
          userId: ctx.userId,
        })),
      });
    }

    await writeAudit(ctx, 'CANCEL_ORDER', 'SalesOrder', id, tx, {
      from: order.status,
      to: 'CANCELLED',
    });
    return result;
  });

  return toDTO(cancelled);
}
