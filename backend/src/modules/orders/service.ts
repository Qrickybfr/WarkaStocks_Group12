import { OrderStatus, Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { nextNumber } from '../../shared/numbering';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { CreateOrderInput, OrderDTO } from './schema';

const ORDER_TRANSITIONS: Record<'complete' | 'cancel', readonly OrderStatus[]> = {
  complete: ['CONFIRMED'],
  cancel: ['PENDING', 'CONFIRMED'],
};

const orderSelect = {
  id: true,
  orderNumber: true,
  status: true,
  total: true,
  customerId: true,
  createdBy: true,
  createdAt: true,
  updatedAt: true,
  customer: {
    select: { id: true, name: true, phone: true },
  },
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

type DbClient = Prisma.TransactionClient | typeof prisma;

async function findOrderLocationId(
  ctx: TenantCtx,
  orderNumber: string,
  client: DbClient = prisma
): Promise<string | null> {
  const movement = await client.stockMovement.findFirst({
    where: {
      businessId: ctx.businessId,
      type: 'SALE',
      reason: `Order ${orderNumber}`,
    },
    select: { locationId: true },
  });
  return movement?.locationId ?? null;
}

function toDTO(order: SelectedOrder, locationId: string | null): OrderDTO {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    orderNo: order.orderNumber,
    status: order.status,
    total: order.total.toFixed(2),
    locationId,
    customerId: order.customerId,
    customer: order.customer,
    createdBy: order.createdBy,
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

export async function createOrder(
  ctx: TenantCtx,
  input: CreateOrderInput,
  externalTx?: Prisma.TransactionClient
): Promise<OrderDTO> {
  const db: DbClient = externalTx ?? prisma;
  const sortedItems = [...input.items].sort((a, b) =>
    a.productId.localeCompare(b.productId)
  );
  const productIds = sortedItems.map((i) => i.productId);

  const location = await db.location.findFirst({
    where: { id: input.locationId, businessId: ctx.businessId },
    select: { id: true, active: true },
  });
  const customer = input.customerId
    ? await db.customer.findFirst({
        where: { id: input.customerId, businessId: ctx.businessId },
        select: { id: true },
      })
    : null;
  const products = await db.product.findMany({
    where: { id: { in: productIds }, businessId: ctx.businessId },
    select: { id: true, price: true, active: true },
  });

  if (!location) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
  }

  if (!location.active) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Location is not active');
  }

  const actor = await db.user.findUnique({
    where: { id: ctx.userId },
    select: { locationId: true },
  });
  if (ctx.role === 'SALES_REP' && actor?.locationId && actor.locationId !== input.locationId) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      403,
      'You can only create orders in your assigned branch'
    );
  }

  if (input.customerId && !customer) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Customer not found');
  }

  if (products.length !== productIds.length) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }

  if (products.some((p) => !p.active)) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Product is not active');
  }

  const priceMap = new Map<string, Prisma.Decimal>(
    products.map((p) => [p.id, p.price])
  );

  let total = new Prisma.Decimal(0);
  const preparedItems = sortedItems.map((item) => {
    const unitPrice = priceMap.get(item.productId)!;
    const lineTotal = unitPrice.mul(item.quantity);
    total = total.add(lineTotal);
    return {
      productId: item.productId,
      quantity: item.quantity,
      unitPrice,
      lineTotal,
    };
  });

  const runWork = async (tx: Prisma.TransactionClient) => {
    for (const item of preparedItems) {
      const updated = await tx.$queryRaw<Array<{ quantity: number }>>`
        UPDATE "StockLevel"
        SET "quantity" = "quantity" - ${item.quantity}, "updatedAt" = NOW()
        WHERE "businessId" = ${ctx.businessId}
          AND "productId" = ${item.productId}
          AND "locationId" = ${input.locationId}
          AND "quantity" >= ${item.quantity}
        RETURNING "quantity"
      `;

      if (updated.length === 0) {
        const current = await tx.stockLevel.findUnique({
          where: {
            productId_locationId: {
              productId: item.productId,
              locationId: input.locationId,
            },
          },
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

    const orderNumber = await nextNumber(tx, ctx.businessId, 'sales_order', 'SO', 6);
    const movementReason = `Order ${orderNumber}`;

    const order = await tx.salesOrder.create({
      data: {
        businessId: ctx.businessId,
        orderNumber,
        customerId: input.customerId ?? null,
        total,
        status: 'CONFIRMED',
        createdBy: ctx.userId,
        items: {
          create: preparedItems.map((item) => ({
            businessId: ctx.businessId,
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            lineTotal: item.lineTotal,
          })),
        },
      },
      select: orderSelect,
    });

    await tx.stockMovement.createMany({
      data: preparedItems.map((item) => ({
        businessId: ctx.businessId,
        productId: item.productId,
        locationId: input.locationId,
        type: 'SALE',
        amount: -item.quantity,
        reason: movementReason,
        userId: ctx.userId,
      })),
    });

    await writeAudit(ctx, 'CREATE_ORDER', 'SalesOrder', order.id, tx);
    return order;
  };

  const created = externalTx ? await runWork(externalTx) : await prisma.$transaction(runWork);

  return toDTO(created, input.locationId);
}

export async function listOrders(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const status =
    typeof query.status === 'string' && query.status
      ? (query.status as OrderStatus)
      : undefined;
  const customerId =
    typeof query.customerId === 'string' && query.customerId.trim()
      ? query.customerId.trim()
      : undefined;
  const from = typeof query.from === 'string' && query.from ? new Date(query.from) : undefined;
  const to = typeof query.to === 'string' && query.to ? new Date(query.to) : undefined;

  const where: Prisma.SalesOrderWhereInput = {
    businessId: ctx.businessId,
    ...(status ? { status } : {}),
    ...(customerId ? { customerId } : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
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

  const locationByReason = new Map<string, string>();
  if (orders.length > 0) {
    const movements = await withDbReadRetry(() =>
      prisma.stockMovement.findMany({
        where: {
          businessId: ctx.businessId,
          type: 'SALE',
          reason: { in: orders.map((o) => `Order ${o.orderNumber}`) },
        },
        select: { reason: true, locationId: true },
      })
    );

    for (const movement of movements) {
      if (movement.reason && !locationByReason.has(movement.reason)) {
        locationByReason.set(movement.reason, movement.locationId);
      }
    }
  }

  return paginatedResponse(
    orders.map((order) =>
      toDTO(order, locationByReason.get(`Order ${order.orderNumber}`) ?? null)
    ),
    page,
    pageSize,
    total
  );
}

export async function getOrderById(ctx: TenantCtx, id: string): Promise<OrderDTO> {
  const order = await withDbReadRetry(() =>
    prisma.salesOrder.findFirst({
      where: { id, businessId: ctx.businessId },
      select: orderSelect,
    })
  );

  if (!order) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Order not found');
  }

  const locationId = await withDbReadRetry(() => findOrderLocationId(ctx, order.orderNumber));
  return toDTO(order, locationId);
}

export async function completeOrder(ctx: TenantCtx, id: string): Promise<OrderDTO> {
  const completed = await prisma.$transaction(async (tx) => {
    const updated = await tx.salesOrder.updateMany({
      where: {
        id,
        businessId: ctx.businessId,
        status: { in: [...ORDER_TRANSITIONS.complete] },
      },
      data: { status: 'COMPLETED' },
    });

    if (updated.count === 0) {
      const exists = await tx.salesOrder.findFirst({
        where: { id, businessId: ctx.businessId },
        select: { id: true },
      });

      if (!exists) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Order not found');
      }

      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Only CONFIRMED orders can be completed'
      );
    }

    await writeAudit(ctx, 'COMPLETE_ORDER', 'SalesOrder', id, tx);

    const order = await tx.salesOrder.findFirstOrThrow({
      where: { id, businessId: ctx.businessId },
      select: orderSelect,
    });
    const locationId = await findOrderLocationId(ctx, order.orderNumber, tx);
    return { order, locationId };
  });

  return toDTO(completed.order, completed.locationId);
}

export async function cancelOrder(ctx: TenantCtx, id: string): Promise<OrderDTO> {
  const cancelled = await prisma.$transaction(async (tx) => {
    const updated = await tx.salesOrder.updateMany({
      where: {
        id,
        businessId: ctx.businessId,
        status: { in: [...ORDER_TRANSITIONS.cancel] },
      },
      data: { status: 'CANCELLED' },
    });

    if (updated.count === 0) {
      const exists = await tx.salesOrder.findFirst({
        where: { id, businessId: ctx.businessId },
        select: { id: true },
      });

      if (!exists) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Order not found');
      }

      throw new AppError(
        ERROR_CODES.ORDER_NOT_CANCELLABLE,
        409,
        'Order cannot be cancelled in its current status'
      );
    }

    const order = await tx.salesOrder.findFirstOrThrow({
      where: { id, businessId: ctx.businessId },
      select: orderSelect,
    });

    const saleMovement = await tx.stockMovement.findFirst({
      where: {
        businessId: ctx.businessId,
        type: 'SALE',
        reason: `Order ${order.orderNumber}`,
      },
      select: { locationId: true },
    });

    if (saleMovement) {
      const sortedItems = [...order.items].sort((a, b) =>
        a.productId.localeCompare(b.productId)
      );

      for (const item of sortedItems) {
        await tx.$executeRaw`
          UPDATE "StockLevel"
          SET "quantity" = "quantity" + ${item.quantity}, "updatedAt" = NOW()
          WHERE "businessId" = ${ctx.businessId}
            AND "productId" = ${item.productId}
            AND "locationId" = ${saleMovement.locationId}
        `;
      }

      await tx.stockMovement.createMany({
        data: sortedItems.map((item) => ({
          businessId: ctx.businessId,
          productId: item.productId,
          locationId: saleMovement.locationId,
          type: 'SALE_CANCEL',
          amount: item.quantity,
          reason: `Cancel order ${order.orderNumber}`,
          userId: ctx.userId,
        })),
      });
    }

    await writeAudit(ctx, 'CANCEL_ORDER', 'SalesOrder', id, tx);
    return { order, locationId: saleMovement?.locationId ?? null };
  });

  return toDTO(cancelled.order, cancelled.locationId);
}

