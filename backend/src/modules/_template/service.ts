import type { RequestContext } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { CreateTemplateInput } from './schema';

export async function listItems(ctx: RequestContext, query: Record<string, unknown>) {
  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Business context is required');
  }

  const { page, pageSize, skip, take } = parsePagination(query);

  const [items, total] = await Promise.all([
    prisma.category.findMany({
      where: { businessId: ctx.businessId },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.category.count({
      where: { businessId: ctx.businessId },
    }),
  ]);

  return paginatedResponse(
    items.map((item) => ({
      id: item.id,
      name: item.name,
      createdAt: item.createdAt.toISOString(),
    })),
    page,
    pageSize,
    total
  );
}

export async function getItemById(ctx: RequestContext, id: string) {
  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Business context is required');
  }

  const item = await prisma.category.findFirst({
    where: { id, businessId: ctx.businessId },
  });

  if (!item) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Item not found');
  }

  return {
    id: item.id,
    name: item.name,
    createdAt: item.createdAt.toISOString(),
  };
}

export async function createItem(ctx: RequestContext, input: CreateTemplateInput) {
  if (!ctx.businessId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Business context is required');
  }

  const item = await prisma.category.create({
    data: {
      businessId: ctx.businessId,
      name: input.name,
    },
  });

  return {
    id: item.id,
    name: item.name,
    createdAt: item.createdAt.toISOString(),
  };
}

