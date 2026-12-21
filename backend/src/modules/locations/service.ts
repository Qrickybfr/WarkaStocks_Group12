import type { TenantCtx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { LocationDTO } from './schema';

export async function listLocations(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const where = { businessId: ctx.businessId };

  const [locations, total] = await Promise.all([
    prisma.location.findMany({
      where,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip,
      take,
      select: {
        id: true,
        name: true,
        type: true,
        address: true,
        active: true,
      },
    }),
    prisma.location.count({ where }),
  ]);

  return paginatedResponse<LocationDTO>(locations, page, pageSize, total);
}
