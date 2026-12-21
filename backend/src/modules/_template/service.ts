/**
 * service.ts — Business rules and Prisma database calls for this module.
 * Every tenant service function takes ctx: TenantCtx (non-null businessId)
 * as its first argument, filters every query by ctx.businessId, and throws
 * AppError(NOT_FOUND, 404) when a record does not exist in that business.
 */
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { CreateTemplateInput, TemplateItemDTO } from './schema';

function toDTO(item: { id: string; name: string; createdAt: Date }): TemplateItemDTO {
  return {
    id: item.id,
    name: item.name,
    createdAt: item.createdAt.toISOString(),
  };
}

export async function listItems(ctx: TenantCtx, query: Record<string, unknown>) {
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

  return paginatedResponse(items.map(toDTO), page, pageSize, total);
}

export async function getItemById(ctx: TenantCtx, id: string): Promise<TemplateItemDTO> {
  const item = await prisma.category.findFirst({
    where: { id, businessId: ctx.businessId },
    select: { id: true, name: true, createdAt: true },
  });

  if (!item) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Item not found');
  }

  return toDTO(item);
}

export async function createItem(
  ctx: TenantCtx,
  input: CreateTemplateInput
): Promise<TemplateItemDTO> {
  const item = await prisma.$transaction(async (tx) => {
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

  return toDTO(item);
}
