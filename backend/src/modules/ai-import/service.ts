import { Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { extractRowsFromPhoto, type ExtractedRow } from './gemini';
import type { ConfirmImportDTO, ConfirmImportInput, ImportDTO, ImportRowDTO } from './schema';

const NAME_SIMILARITY = 0.6;
const DEFAULT_REORDER_POINT = 10;

/** Reads the real type from the file's first bytes; the declared type is not trusted. */
export function detectImageType(image: Buffer): string | null {
  if (image.length < 12) return null;
  if (image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff) return 'image/jpeg';
  if (image.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (image.toString('latin1', 0, 4) === 'RIFF' && image.toString('latin1', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

async function matchProduct(
  ctx: TenantCtx,
  row: ExtractedRow
): Promise<{ id: string; name: string } | null> {
  const [match] = await prisma.$queryRaw<Array<{ id: string; name: string }>>`
    SELECT "id", "name"
    FROM "Product"
    WHERE "businessId" = ${ctx.businessId}
      AND "active" = true
      AND (
        LOWER("sku") = LOWER(${row.sku ?? ''})
        OR similarity(LOWER("name"), LOWER(${row.name})) >= ${NAME_SIMILARITY}
      )
    ORDER BY (LOWER("sku") = LOWER(${row.sku ?? ''})) DESC,
             similarity(LOWER("name"), LOWER(${row.name})) DESC,
             "id" ASC
    LIMIT 1
  `;
  return match ?? null;
}

export async function extractImport(ctx: TenantCtx, image: Buffer): Promise<ImportDTO> {
  const mimeType = detectImageType(image);
  if (!mimeType) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Choose a JPEG, PNG or WebP photo');
  }

  const extracted = await extractRowsFromPhoto(image, mimeType);
  const rows: ImportRowDTO[] = [];
  for (const row of extracted) {
    const match = await matchProduct(ctx, row);
    rows.push({
      rawName: row.name,
      sku: row.sku,
      quantity: row.quantity,
      unit: row.unit,
      costPrice: row.costPrice,
      sellingPrice: row.sellingPrice,
      sold: row.sold,
      confidence: row.confidence,
      matchedProductId: match?.id ?? null,
      matchedProductName: match?.name ?? null,
    });
  }

  const draft = await prisma.stockImport.create({
    data: {
      businessId: ctx.businessId,
      createdBy: ctx.userId,
      extractedRows: rows as unknown as Prisma.InputJsonValue,
    },
    select: { id: true, createdAt: true },
  });
  return { id: draft.id, status: 'DRAFT', createdAt: draft.createdAt.toISOString(), rows };
}

export async function getImport(ctx: TenantCtx, id: string): Promise<ImportDTO> {
  const found = await withDbReadRetry(() =>
    prisma.stockImport.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true, status: true, createdAt: true, extractedRows: true },
    })
  );
  if (!found) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Import not found');
  }
  return {
    id: found.id,
    status: found.status,
    createdAt: found.createdAt.toISOString(),
    rows: found.extractedRows as unknown as ImportRowDTO[],
  };
}

async function assertImportLocation(
  ctx: TenantCtx,
  locationId: string,
  tx: Prisma.TransactionClient
): Promise<void> {
  const location = await tx.location.findFirst({
    where: { id: locationId, businessId: ctx.businessId },
    select: { active: true },
  });
  if (!location) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
  }
  if (!location.active) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Location is not active');
  }
  if (ctx.role === 'STOREKEEPER') {
    const user = await tx.user.findUnique({
      where: { id: ctx.userId },
      select: { locationId: true },
    });
    if (user?.locationId && user.locationId !== locationId) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        403,
        'You can only import stock into your assigned branch'
      );
    }
  }
}

async function createProducts(
  ctx: TenantCtx,
  rows: Array<Extract<ConfirmImportInput['rows'][number], { action: 'CREATE' }>>,
  tx: Prisma.TransactionClient
): Promise<Array<{ productId: string; quantity: number }>> {
  if (rows.length === 0) return [];
  const [settings, locations] = await Promise.all([
    tx.businessSetting.findUnique({
      where: { businessId: ctx.businessId },
      select: { defaultReorderPoint: true },
    }),
    tx.location.findMany({ where: { businessId: ctx.businessId }, select: { id: true } }),
  ]);

  const created: Array<{ productId: string; quantity: number }> = [];
  for (const row of rows) {
    const taken = await tx.product.findFirst({
      where: {
        businessId: ctx.businessId,
        OR: [
          { sku: { equals: row.sku, mode: 'insensitive' } },
          { active: true, name: { equals: row.name, mode: 'insensitive' } },
        ],
      },
      select: { name: true, sku: true },
    });
    if (taken) {
      throw new AppError(
        ERROR_CODES.DUPLICATE_SKU,
        409,
        `"${row.name}" (${row.sku}) clashes with the existing product "${taken.name}" (${taken.sku}). Choose the existing product instead.`
      );
    }

    const product = await tx.product.create({
      data: {
        businessId: ctx.businessId,
        sku: row.sku,
        name: row.name,
        unit: row.unit,
        price: row.price,
        costPrice: row.costPrice,
        reorderPoint: settings?.defaultReorderPoint ?? DEFAULT_REORDER_POINT,
        stockLevels: {
          create: locations.map(({ id }) => ({ businessId: ctx.businessId, locationId: id })),
        },
      },
      select: { id: true },
    });
    created.push({ productId: product.id, quantity: row.quantity });
  }
  return created;
}

/**
 * Saves the checked rows in one transaction: all of them or none. Quantities are
 * added to the stock already there; correcting a count is a stock adjustment.
 */
export async function confirmImport(
  ctx: TenantCtx,
  input: ConfirmImportInput,
  tx: Prisma.TransactionClient
): Promise<ConfirmImportDTO> {
  if (input.importId) {
    const [draft] = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT "status"::text AS "status"
      FROM "StockImport"
      WHERE "id" = ${input.importId} AND "businessId" = ${ctx.businessId}
      FOR UPDATE
    `;
    if (!draft) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Import not found');
    }
    if (draft.status !== 'DRAFT') {
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'This import has already been confirmed'
      );
    }
  }
  await assertImportLocation(ctx, input.locationId, tx);

  const updates = input.rows.filter((row) => row.action === 'UPDATE');
  const known = await tx.product.count({
    where: {
      id: { in: updates.map((row) => row.productId) },
      businessId: ctx.businessId,
      active: true,
    },
  });
  if (known !== updates.length) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
  }

  const created = await createProducts(
    ctx,
    input.rows.filter((row) => row.action === 'CREATE'),
    tx
  );
  const additions = [...updates, ...created]
    .map(({ productId, quantity }) => ({ productId, quantity }))
    .filter((row) => row.quantity > 0)
    .sort((a, b) => a.productId.localeCompare(b.productId));

  for (const row of additions) {
    await tx.$executeRaw`
      INSERT INTO "StockLevel" ("id", "businessId", "productId", "locationId", "quantity", "updatedAt")
      VALUES (gen_random_uuid()::text, ${ctx.businessId}, ${row.productId}, ${input.locationId}, ${row.quantity}, NOW())
      ON CONFLICT ("productId", "locationId")
      DO UPDATE SET "quantity" = "StockLevel"."quantity" + ${row.quantity}, "updatedAt" = NOW()
    `;
  }
  await tx.stockMovement.createMany({
    data: additions.map((row) => ({
      businessId: ctx.businessId,
      productId: row.productId,
      locationId: input.locationId,
      type: 'OPENING_IMPORT' as const,
      amount: row.quantity,
      reason: input.importId ? 'Stock import from photo' : 'Stock import entered by hand',
      userId: ctx.userId,
    })),
  });

  const confirmed = {
    status: 'CONFIRMED' as const,
    confirmedAt: new Date(),
    locationId: input.locationId,
    confirmedRows: JSON.parse(JSON.stringify(input.rows)) as Prisma.InputJsonValue,
  };
  const { id } = input.importId
    ? await tx.stockImport.update({
        where: { id: input.importId },
        data: confirmed,
        select: { id: true },
      })
    : await tx.stockImport.create({
        data: {
          ...confirmed,
          businessId: ctx.businessId,
          createdBy: ctx.userId,
          extractedRows: [],
        },
        select: { id: true },
      });

  const result = {
    createdProducts: created.length,
    updatedProducts: updates.length,
    unitsAdded: additions.reduce((sum, row) => sum + row.quantity, 0),
  };
  await writeAudit(ctx, 'CONFIRM_STOCK_IMPORT', 'StockImport', id, tx, {
    ...result,
    locationId: input.locationId,
  });
  return { id, ...result };
}
