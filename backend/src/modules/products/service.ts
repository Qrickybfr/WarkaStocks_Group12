import { Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma } from '../../shared/db';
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
  categoryId: string;
  categoryName: string;
  unit: string;
  price: Prisma.Decimal | string;
  costPrice: Prisma.Decimal | string;
  reorderPoint: number;
  deliveryTimeDays: number;
  active: boolean;
  totalQuantity: number;
  lowStock: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function formatDecimal(val: Prisma.Decimal | string): string {
  return new Prisma.Decimal(val).toFixed(2);
}

export async function listProducts(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const active = query.active === 'false' ? false : true;
  const search = typeof query.search === 'string' && query.search.trim() ? query.search.trim() : null;
  const categoryId =
    typeof query.categoryId === 'string' && query.categoryId.trim() ? query.categoryId.trim() : null;
  const lowStockFilter =
    query.lowStock === 'true' ? true : query.lowStock === 'false' ? false : null;

  const conditions: Prisma.Sql[] = [
    Prisma.sql`p."businessId" = ${ctx.businessId}`,
    Prisma.sql`p."active" = ${active}`,
  ];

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
        COALESCE(SUM(sl."quantity"), 0)::int AS "totalQuantity",
        (COALESCE(SUM(sl."quantity"), 0) <= p."reorderPoint") AS "lowStock",
        p."createdAt",
        p."updatedAt"
      FROM "Product" p
      INNER JOIN "Category" c ON c."id" = p."categoryId"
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
    deliveryTimeDays: row.deliveryTimeDays,
    active: row.active,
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
    categoryName: product.category.name,
    unit: product.unit,
    price: product.price.toFixed(2),
    costPrice: product.costPrice.toFixed(2),
    reorderPoint: product.reorderPoint,
    deliveryTimeDays: product.deliveryTimeDays,
    active: product.active,
    totalQuantity,
    lowStock: totalQuantity <= product.reorderPoint,
    stockByLocation,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

export async function createProduct(
  ctx: TenantCtx,
  input: CreateProductInput
): Promise<ProductDTO> {
  const category = await prisma.category.findFirst({
    where: { id: input.categoryId, businessId: ctx.businessId },
    select: { id: true },
  });

  if (!category) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Category not found');
  }

  try {
    const productId = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          businessId: ctx.businessId,
          sku: input.sku,
          name: input.name,
          categoryId: input.categoryId,
          unit: input.unit,
          price: new Prisma.Decimal(input.price),
          costPrice: new Prisma.Decimal(input.costPrice),
          reorderPoint: input.reorderPoint,
          deliveryTimeDays: input.deliveryTimeDays,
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
            quantity: 0,
          })),
        });
      }

      await writeAudit(ctx, 'CREATE', 'Product', created.id, tx);
      return created.id;
    });

    return getProductDTO(ctx, productId);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(ERROR_CODES.DUPLICATE_SKU, 409, 'Product SKU already exists');
    }
    throw err;
  }
}

export async function updateProduct(
  ctx: TenantCtx,
  id: string,
  input: UpdateProductInput
): Promise<ProductDTO> {
  const existing = await prisma.product.findFirst({
    where: { id, businessId: ctx.businessId },
    select: { id: true },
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
      await tx.product.update({
        where: { id },
        data: {
          ...(input.sku !== undefined ? { sku: input.sku } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
          ...(input.unit !== undefined ? { unit: input.unit } : {}),
          ...(input.price !== undefined ? { price: new Prisma.Decimal(input.price) } : {}),
          ...(input.costPrice !== undefined
            ? { costPrice: new Prisma.Decimal(input.costPrice) }
            : {}),
          ...(input.reorderPoint !== undefined ? { reorderPoint: input.reorderPoint } : {}),
          ...(input.deliveryTimeDays !== undefined
            ? { deliveryTimeDays: input.deliveryTimeDays }
            : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
        },
      });

      await writeAudit(ctx, 'UPDATE', 'Product', id, tx);
    });

    return getProductDTO(ctx, id);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(ERROR_CODES.DUPLICATE_SKU, 409, 'Product SKU already exists');
    }
    throw err;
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

  const [items, total] = await Promise.all([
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
  ]);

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
  try {
    const category = await prisma.$transaction(async (tx) => {
      const created = await tx.category.create({
        data: {
          businessId: ctx.businessId,
          name: input.name,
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
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(ERROR_CODES.VALIDATION_FAILED, 409, 'Category name already exists', {
        name: ['Category name already exists in this business'],
      });
    }
    throw err;
  }
}

