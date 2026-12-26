import { Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type {
  CategoryDTO,
  CreateCategoryInput,
  CreateProductInput,
  ProductDTO,
  StockByLocationDTO,
  UpdateProductInput,
} from './schema';

interface RawProductRow {
  id: string;
  sku: string;
  name: string;
  categoryId: string | null;
  categoryName: string | null;
  unit: string;
  price: Prisma.Decimal | string;
  costPrice: Prisma.Decimal | string;
  reorderPoint: number;
  deliveryTimeDays: number;
  active: boolean;
  imageUrl: string | null;
  totalQuantity: number;
  lowStock: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function formatDecimal(val: Prisma.Decimal | string): string {
  return new Prisma.Decimal(val).toFixed(2);
}

function normalizeProductName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function listProducts(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const activeParam = typeof query.active === 'string' ? query.active : 'true';
  const search = typeof query.search === 'string' && query.search.trim() ? query.search.trim() : null;
  const categoryId =
    typeof query.categoryId === 'string' && query.categoryId.trim() ? query.categoryId.trim() : null;
  const lowStockFilter =
    query.lowStock === 'true' ? true : query.lowStock === 'false' ? false : null;

  const conditions: Prisma.Sql[] = [Prisma.sql`p."businessId" = ${ctx.businessId}`];
  if (activeParam === 'true') {
    conditions.push(Prisma.sql`p."active" = true`);
  } else if (activeParam === 'false') {
    conditions.push(Prisma.sql`p."active" = false`);
  }

  if (categoryId) {
    conditions.push(Prisma.sql`p."categoryId" = ${categoryId}`);
  }

  if (search) {
    const pattern = `%${search}%`;
    conditions.push(Prisma.sql`(p."name" ILIKE ${pattern} OR p."sku" ILIKE ${pattern})`);
  }

  const whereClause = Prisma.join(conditions, ' AND ');

  const havingClause =
    lowStockFilter === true
      ? Prisma.sql`HAVING COALESCE(SUM(sl."quantity"), 0) <= p."reorderPoint"`
      : lowStockFilter === false
        ? Prisma.sql`HAVING COALESCE(SUM(sl."quantity"), 0) > p."reorderPoint"`
        : Prisma.empty;

  const [rows, countRows] = await Promise.all([
    prisma.$queryRaw<RawProductRow[]>`
      SELECT
        p."id",
        p."sku",
        p."name",
        p."categoryId",
        c."name" AS "categoryName",
        p."unit",
        p."price",
        p."costPrice",
        p."reorderPoint",
        p."deliveryTimeDays",
        p."active",
        p."imageUrl",
        COALESCE(SUM(sl."quantity"), 0)::int AS "totalQuantity",
        (COALESCE(SUM(sl."quantity"), 0) <= p."reorderPoint") AS "lowStock",
        p."createdAt",
        p."updatedAt"
      FROM "Product" p
      LEFT JOIN "Category" c ON c."id" = p."categoryId"
      LEFT JOIN "StockLevel" sl
        ON sl."productId" = p."id" AND sl."businessId" = p."businessId"
      WHERE ${whereClause}
      GROUP BY p."id", c."name"
      ${havingClause}
      ORDER BY p."createdAt" DESC, p."id" DESC
      LIMIT ${take} OFFSET ${skip}
    `,
    prisma.$queryRaw<Array<{ total: number }>>`
      SELECT COUNT(*)::int AS "total"
      FROM (
        SELECT p."id"
        FROM "Product" p
        LEFT JOIN "StockLevel" sl
          ON sl."productId" = p."id" AND sl."businessId" = p."businessId"
        WHERE ${whereClause}
        GROUP BY p."id"
        ${havingClause}
      ) sub
    `,
  ]);

  const total = countRows[0]?.total ?? 0;

  if (rows.length === 0) {
    return paginatedResponse<ProductDTO>([], page, pageSize, total);
  }

  const productIds = rows.map((r) => r.id);
  const stockLevels = await prisma.stockLevel.findMany({
    where: {
      businessId: ctx.businessId,
      productId: { in: productIds },
    },
    select: {
      productId: true,
      locationId: true,
      quantity: true,
      location: {
        select: { name: true, type: true },
      },
    },
    orderBy: { location: { name: 'asc' } },
  });

  const stockMap = new Map<string, StockByLocationDTO[]>();
  for (const sl of stockLevels) {
    const arr = stockMap.get(sl.productId) ?? [];
    arr.push({
      locationId: sl.locationId,
      locationName: sl.location.name,
      locationType: sl.location.type,
      quantity: sl.quantity,
    });
    stockMap.set(sl.productId, arr);
  }

  const items: ProductDTO[] = rows.map((row) => ({
    id: row.id,
    sku: row.sku,
    name: row.name,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    unit: row.unit,
    price: formatDecimal(row.price),
    costPrice: formatDecimal(row.costPrice),
    reorderPoint: row.reorderPoint,
    leadTimeDays: row.deliveryTimeDays,
    isActive: row.active,
    imageUrl: row.imageUrl ?? null,
    totalQuantity: Number(row.totalQuantity),
    lowStock: Boolean(row.lowStock),
    stockByLocation: stockMap.get(row.id) ?? [],
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  }));

  return paginatedResponse(items, page, pageSize, total);
}

async function getProductDTO(ctx: TenantCtx, id: string): Promise<ProductDTO> {
  const product = await prisma.product.findFirst({
    where: { id, businessId: ctx.businessId },
    include: {
      category: { select: { name: true } },
      stockLevels: {
        select: {
          locationId: true,
          quantity: true,
          location: { select: { name: true, type: true } },
        },
        orderBy: { location: { name: 'asc' } },
      },
    },
  });

  if (!product) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }

  const stockByLocation: StockByLocationDTO[] = product.stockLevels.map((sl) => ({
    locationId: sl.locationId,
    locationName: sl.location.name,
    locationType: sl.location.type,
    quantity: sl.quantity,
  }));

  const totalQuantity = stockByLocation.reduce((sum, s) => sum + s.quantity, 0);

  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    categoryId: product.categoryId,
    categoryName: product.category?.name ?? null,
    unit: product.unit,
    price: product.price.toFixed(2),
    costPrice: product.costPrice.toFixed(2),
    reorderPoint: product.reorderPoint,
    leadTimeDays: product.deliveryTimeDays,
    isActive: product.active,
    imageUrl: product.imageUrl ?? null,
    totalQuantity,
    lowStock: totalQuantity <= product.reorderPoint,
    stockByLocation,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

async function assertUniqueActiveProductFields(
  tx: Prisma.TransactionClient,
  businessId: string,
  sku: string | undefined,
  name: string | undefined,
  excludeId?: string
): Promise<void> {
  if (sku !== undefined) {
    const trimmedSku = sku.trim().toLowerCase();
    const dupSku = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Product"
      WHERE "businessId" = ${businessId}
        AND "active" = true
        AND LOWER(TRIM("sku")) = ${trimmedSku}
        ${excludeId ? Prisma.sql`AND "id" <> ${excludeId}` : Prisma.empty}
      LIMIT 1
    `;
    if (dupSku.length > 0) {
      throw new AppError(ERROR_CODES.DUPLICATE_SKU, 409, 'Product SKU already exists');
    }
  }

  if (name !== undefined) {
    const normName = normalizeProductName(name);
    const dupName = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Product"
      WHERE "businessId" = ${businessId}
        AND "active" = true
        AND regexp_replace(LOWER(TRIM("name")), '\s+', ' ', 'g') = ${normName}
        ${excludeId ? Prisma.sql`AND "id" <> ${excludeId}` : Prisma.empty}
      LIMIT 1
    `;
    if (dupName.length > 0) {
      throw new AppError(
        ERROR_CODES.VALIDATION_FAILED,
        400,
        'A product with this name already exists.',
        { name: ['A product with this name already exists.'] }
      );
    }
  }
}

function handleProductUniqueViolation(err: unknown): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    const msg = err.message ?? '';
    if (msg.includes('Product_businessId_name_active_key')) {
      throw new AppError(
        ERROR_CODES.VALIDATION_FAILED,
        400,
        'A product with this name already exists.',
        { name: ['A product with this name already exists.'] }
      );
    }
    throw new AppError(ERROR_CODES.DUPLICATE_SKU, 409, 'Product SKU already exists');
  }
  throw err;
}

export async function createProduct(
  ctx: TenantCtx,
  input: CreateProductInput
): Promise<ProductDTO> {
  if (input.categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: input.categoryId, businessId: ctx.businessId },
      select: { id: true },
    });

    if (!category) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Category not found');
    }
  }

  try {
    const productId = await prisma.$transaction(async (tx) => {
      await assertUniqueActiveProductFields(tx, ctx.businessId, input.sku, input.name);

      let targetOpeningLocationId: string | null = null;
      const openingStock = input.openingStock ?? 0;

      if (openingStock > 0) {
        if (input.openingLocationId) {
          const loc = await tx.location.findFirst({
            where: { id: input.openingLocationId, businessId: ctx.businessId },
            select: { id: true, active: true },
          });
          if (!loc) {
            throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
          }
          if (loc.active) {
            targetOpeningLocationId = loc.id;
          }
        }

        if (!targetOpeningLocationId) {
          const firstActive = await tx.location.findFirst({
            where: { businessId: ctx.businessId, active: true },
            orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
            select: { id: true },
          });
          if (!firstActive) {
            throw new AppError(
              ERROR_CODES.VALIDATION_FAILED,
              400,
              'No active location available for opening stock'
            );
          }
          targetOpeningLocationId = firstActive.id;
        }

        if (ctx.role !== 'BUSINESS_ADMIN') {
          const user = await tx.user.findUnique({
            where: { id: ctx.userId },
            select: { locationId: true },
          });
          if (user?.locationId && user.locationId !== targetOpeningLocationId) {
            throw new AppError(
              ERROR_CODES.FORBIDDEN,
              403,
              'You can only add opening stock in your assigned branch'
            );
          }
        }
      }

      const created = await tx.product.create({
        data: {
          businessId: ctx.businessId,
          sku: input.sku.trim(),
          name: input.name.trim(),
          categoryId: input.categoryId ?? null,
          unit: input.unit,
          price: new Prisma.Decimal(input.price),
          costPrice: new Prisma.Decimal(input.costPrice),
          reorderPoint: input.reorderPoint,
          deliveryTimeDays: input.leadTimeDays,
          imageUrl: input.imageUrl ?? null,
        },
        select: { id: true },
      });

      const locations = await tx.location.findMany({
        where: { businessId: ctx.businessId },
        select: { id: true },
        orderBy: { id: 'asc' },
      });

      if (locations.length > 0) {
        await tx.stockLevel.createMany({
          data: locations.map((loc) => ({
            businessId: ctx.businessId,
            productId: created.id,
            locationId: loc.id,
            quantity: loc.id === targetOpeningLocationId ? openingStock : 0,
          })),
        });
      }

      if (openingStock > 0 && targetOpeningLocationId) {
        await tx.stockMovement.create({
          data: {
            businessId: ctx.businessId,
            productId: created.id,
            locationId: targetOpeningLocationId,
            type: 'OPENING_IMPORT',
            amount: openingStock,
            reason: 'Opening stock',
            userId: ctx.userId,
          },
        });
      }

      await writeAudit(ctx, 'CREATE', 'Product', created.id, tx);
      return created.id;
    });

    return getProductDTO(ctx, productId);
  } catch (err) {
    handleProductUniqueViolation(err);
  }
}

export async function updateProduct(
  ctx: TenantCtx,
  id: string,
  input: UpdateProductInput
): Promise<ProductDTO> {
  const existing = await prisma.product.findFirst({
    where: { id, businessId: ctx.businessId },
    select: { id: true, sku: true, name: true, active: true },
  });

  if (!existing) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }

  if (input.categoryId) {
    const category = await prisma.category.findFirst({
      where: { id: input.categoryId, businessId: ctx.businessId },
      select: { id: true },
    });
    if (!category) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Category not found');
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const willBeActive = input.isActive !== undefined ? input.isActive : existing.active;
      if (willBeActive) {
        await assertUniqueActiveProductFields(
          tx,
          ctx.businessId,
          input.sku ?? existing.sku,
          input.name ?? existing.name,
          id
        );
      }

      await tx.product.update({
        where: { id },
        data: {
          ...(input.sku !== undefined ? { sku: input.sku.trim() } : {}),
          ...(input.name !== undefined ? { name: input.name.trim() } : {}),
          ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
          ...(input.unit !== undefined ? { unit: input.unit } : {}),
          ...(input.price !== undefined ? { price: new Prisma.Decimal(input.price) } : {}),
          ...(input.costPrice !== undefined
            ? { costPrice: new Prisma.Decimal(input.costPrice) }
            : {}),
          ...(input.reorderPoint !== undefined ? { reorderPoint: input.reorderPoint } : {}),
          ...(input.leadTimeDays !== undefined
            ? { deliveryTimeDays: input.leadTimeDays }
            : {}),
          ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
          ...(input.isActive !== undefined ? { active: input.isActive } : {}),
        },
      });

      await writeAudit(ctx, 'UPDATE', 'Product', id, tx);
    });

    return getProductDTO(ctx, id);
  } catch (err) {
    handleProductUniqueViolation(err);
  }
}

export async function deactivateProduct(ctx: TenantCtx, id: string): Promise<ProductDTO> {
  const existing = await prisma.product.findFirst({
    where: { id, businessId: ctx.businessId },
    select: { id: true },
  });

  if (!existing) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }

  await prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id },
      data: { active: false },
    });

    await writeAudit(ctx, 'DEACTIVATE', 'Product', id, tx);
  });

  return getProductDTO(ctx, id);
}

export async function listCategories(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const [items, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.category.findMany({
        where: { businessId: ctx.businessId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: { id: true, name: true, createdAt: true },
      }),
      prisma.category.count({
        where: { businessId: ctx.businessId },
      }),
    ])
  );

  return paginatedResponse<CategoryDTO>(
    items.map((c) => ({
      id: c.id,
      name: c.name,
      createdAt: c.createdAt.toISOString(),
    })),
    page,
    pageSize,
    total
  );
}

export async function createCategory(
  ctx: TenantCtx,
  input: CreateCategoryInput
): Promise<CategoryDTO> {
  const existing = await prisma.category.findFirst({
    where: {
      businessId: ctx.businessId,
      name: { equals: input.name.trim(), mode: 'insensitive' },
    },
    select: { id: true, name: true, createdAt: true },
  });

  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      createdAt: existing.createdAt.toISOString(),
    };
  }

  const category = await prisma.$transaction(async (tx) => {
    const created = await tx.category.create({
      data: {
        businessId: ctx.businessId,
        name: input.name.trim(),
      },
      select: { id: true, name: true, createdAt: true },
    });

    await writeAudit(ctx, 'CREATE', 'Category', created.id, tx);
    return created;
  });

  return {
    id: category.id,
    name: category.name,
    createdAt: category.createdAt.toISOString(),
  };
}

