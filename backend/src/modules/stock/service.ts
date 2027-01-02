import type { MovementType, Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type {
  AdjustStockInput,
  StockAdjustResultDTO,
  StockItemDTO,
  StockLocationQuantityDTO,
  StockMovementDTO,
  StockTransferResultDTO,
  TransferStockInput,
} from './schema';

export async function createZeroLevelsForLocation(
  tx: Prisma.TransactionClient,
  businessId: string,
  locationId: string
): Promise<void> {
  const products = await tx.product.findMany({
    where: { businessId },
    select: { id: true },
    orderBy: { id: 'asc' },
  });

  if (products.length === 0) {
    return;
  }

  await tx.stockLevel.createMany({
    data: products.map((p) => ({
      businessId,
      productId: p.id,
      locationId,
      quantity: 0,
    })),
    skipDuplicates: true,
  });
}

export async function listStock(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const locationId =
    typeof query.locationId === 'string' && query.locationId.trim() ? query.locationId.trim() : null;
  const productId =
    typeof query.productId === 'string' && query.productId.trim() ? query.productId.trim() : null;
  const search = typeof query.search === 'string' && query.search.trim() ? query.search.trim() : null;

  if (locationId) {
    const loc = await withDbReadRetry(() =>
      prisma.location.findFirst({
        where: { id: locationId, businessId: ctx.businessId },
        select: { id: true },
      })
    );
    if (!loc) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
    }
  }

  const where: Prisma.ProductWhereInput = {
    businessId: ctx.businessId,
    ...(productId ? { id: productId } : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { sku: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [products, total, locations] = await withDbReadRetry(() =>
    Promise.all([
      prisma.product.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: { id: true, sku: true, name: true },
      }),
      prisma.product.count({ where }),
      prisma.location.findMany({
        where: {
          businessId: ctx.businessId,
          ...(locationId ? { id: locationId } : {}),
        },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, type: true },
      }),
    ])
  );

  if (products.length === 0) {
    return paginatedResponse<StockItemDTO>([], page, pageSize, total);
  }

  const levels = await withDbReadRetry(() =>
    prisma.stockLevel.findMany({
      where: {
        businessId: ctx.businessId,
        productId: { in: products.map((p) => p.id) },
        ...(locationId ? { locationId } : {}),
      },
      select: {
        productId: true,
        locationId: true,
        quantity: true,
      },
    })
  );

  const levelMap = new Map<string, number>();
  for (const lvl of levels) {
    levelMap.set(`${lvl.productId}:${lvl.locationId}`, lvl.quantity);
  }

  const items: StockItemDTO[] = products.map((p) => {
    const locQuantities: StockLocationQuantityDTO[] = locations.map((loc) => ({
      locationId: loc.id,
      locationName: loc.name,
      locationType: loc.type,
      quantity: levelMap.get(`${p.id}:${loc.id}`) ?? 0,
    }));

    return {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      totalQuantity: locQuantities.reduce((sum, l) => sum + l.quantity, 0),
      locations: locQuantities,
    };
  });

  return paginatedResponse(items, page, pageSize, total);
}

export async function listMovements(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const productId =
    typeof query.productId === 'string' && query.productId.trim() ? query.productId.trim() : undefined;
  const locationId =
    typeof query.locationId === 'string' && query.locationId.trim() ? query.locationId.trim() : undefined;
  const type = typeof query.type === 'string' && query.type ? (query.type as MovementType) : undefined;
  const search = typeof query.search === 'string' ? query.search.trim() : '';
  const contains = { contains: search, mode: 'insensitive' as const };
  const from = typeof query.from === 'string' && query.from ? new Date(query.from) : undefined;
  const to = typeof query.to === 'string' && query.to ? new Date(query.to) : undefined;

  const where: Prisma.StockMovementWhereInput = {
    businessId: ctx.businessId,
    ...(productId ? { productId } : {}),
    ...(locationId ? { locationId } : {}),
    ...(type ? { type } : {}),
    ...(search
      ? {
          OR: [
            { product: { name: contains } },
            { product: { sku: contains } },
            { user: { name: contains } },
          ],
        }
      : {}),
    ...(from || to
      ? {
          createdAt: {
            ...(from ? { gte: from } : {}),
            ...(to ? { lte: to } : {}),
          },
        }
      : {}),
  };

  const [movements, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.stockMovement.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: {
          id: true,
          productId: true,
          locationId: true,
          type: true,
          amount: true,
          reason: true,
          userId: true,
          createdAt: true,
          product: { select: { sku: true, name: true } },
          location: { select: { name: true } },
          user: { select: { name: true } },
        },
      }),
      prisma.stockMovement.count({ where }),
    ])
  );

  const items: StockMovementDTO[] = movements.map((m) => ({
    id: m.id,
    productId: m.productId,
    productSku: m.product.sku,
    productName: m.product.name,
    locationId: m.locationId,
    locationName: m.location.name,
    type: m.type,
    quantity: m.amount,
    note: m.reason,
    userId: m.userId,
    userName: m.user.name,
    createdAt: m.createdAt.toISOString(),
  }));

  return paginatedResponse(items, page, pageSize, total);
}

async function ensureProductAndLocations(
  ctx: TenantCtx,
  productId: string,
  locationIds: string[],
  client: Prisma.TransactionClient | typeof prisma = prisma
): Promise<void> {
  const uniqueLocationIds = [...new Set(locationIds)];

  const product = await client.product.findFirst({
    where: { id: productId, businessId: ctx.businessId },
    select: { id: true },
  });
  const locations = await client.location.findMany({
    where: { id: { in: uniqueLocationIds }, businessId: ctx.businessId },
    select: { id: true, active: true },
  });

  if (!product) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }

  if (locations.length !== uniqueLocationIds.length) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
  }

  if (locations.some((l) => !l.active)) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Location is not active');
  }
}

async function assertStaffBranch(
  ctx: TenantCtx,
  locationId: string,
  client: Prisma.TransactionClient | typeof prisma = prisma
): Promise<void> {
  const user = await client.user.findUnique({
    where: { id: ctx.userId },
    select: { role: true, locationId: true },
  });

  if (user && user.role !== 'BUSINESS_ADMIN' && user.locationId && user.locationId !== locationId) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      403,
      'You can only perform this action in your assigned branch'
    );
  }
}

export async function transferStock(
  ctx: TenantCtx,
  input: TransferStockInput,
  externalTx?: Prisma.TransactionClient
): Promise<StockTransferResultDTO> {
  if (input.fromLocationId === input.toLocationId) {
    throw new AppError(
      ERROR_CODES.SAME_LOCATION,
      400,
      'Source and destination locations must be different'
    );
  }

  const db = externalTx ?? prisma;
  await ensureProductAndLocations(ctx, input.productId, [
    input.fromLocationId,
    input.toLocationId,
  ], db);
  await assertStaffBranch(ctx, input.fromLocationId, db);

  const sortedLocationIds = [input.fromLocationId, input.toLocationId].sort();

  const runWork = async (tx: Prisma.TransactionClient) => {
    // Ensure rows exist and lock both in sorted locationId order to prevent deadlocks
    for (const locId of sortedLocationIds) {
      await tx.$executeRaw`
        INSERT INTO "StockLevel" ("id", "businessId", "productId", "locationId", "quantity", "updatedAt")
        VALUES (gen_random_uuid()::text, ${ctx.businessId}, ${input.productId}, ${locId}, 0, NOW())
        ON CONFLICT ("productId", "locationId") DO NOTHING
      `;
    }

    await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id"
      FROM "StockLevel"
      WHERE "businessId" = ${ctx.businessId}
        AND "productId" = ${input.productId}
        AND "locationId" IN (${sortedLocationIds[0]}, ${sortedLocationIds[1]})
      ORDER BY "locationId" ASC
      FOR UPDATE
    `;

    let fromQuantity = 0;
    let toQuantity = 0;

    for (const locId of sortedLocationIds) {
      if (locId === input.fromLocationId) {
        const updated = await tx.$queryRaw<Array<{ quantity: number }>>`
          UPDATE "StockLevel"
          SET "quantity" = "quantity" - ${input.quantity}, "updatedAt" = NOW()
          WHERE "businessId" = ${ctx.businessId}
            AND "productId" = ${input.productId}
            AND "locationId" = ${input.fromLocationId}
            AND "quantity" >= ${input.quantity}
          RETURNING "quantity"
        `;

        if (updated.length === 0) {
          const current = await tx.stockLevel.findUnique({
            where: {
              productId_locationId: {
                productId: input.productId,
                locationId: input.fromLocationId,
              },
            },
            select: { quantity: true },
          });
          throw new AppError(
            ERROR_CODES.INSUFFICIENT_STOCK,
            409,
            'Insufficient stock at source location',
            [
              {
                productId: input.productId,
                available: current?.quantity ?? 0,
                requested: input.quantity,
              },
            ]
          );
        }
        fromQuantity = updated[0].quantity;
      } else {
        const updated = await tx.$queryRaw<Array<{ quantity: number }>>`
          UPDATE "StockLevel"
          SET "quantity" = "quantity" + ${input.quantity}, "updatedAt" = NOW()
          WHERE "businessId" = ${ctx.businessId}
            AND "productId" = ${input.productId}
            AND "locationId" = ${input.toLocationId}
          RETURNING "quantity"
        `;
        toQuantity = updated[0].quantity;
      }
    }

    await tx.stockMovement.createMany({
      data: [
        {
          businessId: ctx.businessId,
          productId: input.productId,
          locationId: input.fromLocationId,
          type: 'TRANSFER_OUT',
          amount: -input.quantity,
          reason: input.reason,
          userId: ctx.userId,
        },
        {
          businessId: ctx.businessId,
          productId: input.productId,
          locationId: input.toLocationId,
          type: 'TRANSFER_IN',
          amount: input.quantity,
          reason: input.reason,
          userId: ctx.userId,
        },
      ],
    });

    await writeAudit(ctx, 'STOCK_TRANSFER', 'Product', input.productId, tx, {
      fromLocationId: input.fromLocationId,
      toLocationId: input.toLocationId,
      quantity: input.quantity,
      reason: input.reason,
    });

    return {
      productId: input.productId,
      fromLocationId: input.fromLocationId,
      toLocationId: input.toLocationId,
      quantity: input.quantity,
      fromQuantity,
      toQuantity,
    };
  };

  return externalTx ? runWork(externalTx) : prisma.$transaction(runWork);
}

export async function adjustStock(
  ctx: TenantCtx,
  input: AdjustStockInput,
  externalTx?: Prisma.TransactionClient
): Promise<StockAdjustResultDTO> {
  const db = externalTx ?? prisma;
  await ensureProductAndLocations(ctx, input.productId, [input.locationId], db);
  await assertStaffBranch(ctx, input.locationId, db);

  const runWork = async (tx: Prisma.TransactionClient) => {
    await tx.$executeRaw`
      INSERT INTO "StockLevel" ("id", "businessId", "productId", "locationId", "quantity", "updatedAt")
      VALUES (gen_random_uuid()::text, ${ctx.businessId}, ${input.productId}, ${input.locationId}, 0, NOW())
      ON CONFLICT ("productId", "locationId") DO NOTHING
    `;

    let delta = 0;
    let newQuantity = 0;
    let movementType: MovementType = 'ADJUSTMENT';

    if (input.type === 'COUNT') {
      const rows = await tx.$queryRaw<Array<{ id: string; quantity: number }>>`
        SELECT "id", "quantity"
        FROM "StockLevel"
        WHERE "businessId" = ${ctx.businessId}
          AND "productId" = ${input.productId}
          AND "locationId" = ${input.locationId}
        FOR UPDATE
      `;

      const currentQty = rows[0].quantity;
      delta = input.quantity - currentQty;
      newQuantity = input.quantity;
      movementType = 'ADJUSTMENT';

      await tx.$executeRaw`
        UPDATE "StockLevel"
        SET "quantity" = ${newQuantity}, "updatedAt" = NOW()
        WHERE "id" = ${rows[0].id}
      `;
    } else {
      // DAMAGE
      const updated = await tx.$queryRaw<Array<{ quantity: number }>>`
        UPDATE "StockLevel"
        SET "quantity" = "quantity" - ${input.quantity}, "updatedAt" = NOW()
        WHERE "businessId" = ${ctx.businessId}
          AND "productId" = ${input.productId}
          AND "locationId" = ${input.locationId}
          AND "quantity" >= ${input.quantity}
        RETURNING "quantity"
      `;

      if (updated.length === 0) {
        const current = await tx.stockLevel.findUnique({
          where: {
            productId_locationId: {
              productId: input.productId,
              locationId: input.locationId,
            },
          },
          select: { quantity: true },
        });
        throw new AppError(
          ERROR_CODES.INSUFFICIENT_STOCK,
          409,
          'Stock cannot go below zero',
          [
            {
              productId: input.productId,
              available: current?.quantity ?? 0,
              requested: input.quantity,
            },
          ]
        );
      }

      delta = -input.quantity;
      newQuantity = updated[0].quantity;
      movementType = 'DAMAGE';
    }

    await tx.stockMovement.create({
      data: {
        businessId: ctx.businessId,
        productId: input.productId,
        locationId: input.locationId,
        type: movementType,
        amount: delta,
        reason: input.reason,
        userId: ctx.userId,
      },
    });

    await writeAudit(ctx, 'STOCK_ADJUST', 'Product', input.productId, tx, {
      locationId: input.locationId,
      type: input.type,
      from: newQuantity - delta,
      to: newQuantity,
      reason: input.reason,
    });

    return {
      productId: input.productId,
      locationId: input.locationId,
      type: input.type,
      delta,
      quantity: newQuantity,
    };
  };

  return externalTx ? runWork(externalTx) : prisma.$transaction(runWork);
}

