import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import { createZeroLevelsForLocation } from '../stock/service';
import type { CreateLocationInput, LocationDTO } from './schema';

function toDTO(loc: {
  id: string;
  name: string;
  type: LocationDTO['type'];
  address: string | null;
  active: boolean;
  createdAt: Date;
}): LocationDTO {
  return {
    id: loc.id,
    name: loc.name,
    type: loc.type,
    address: loc.address,
    active: loc.active,
    createdAt: loc.createdAt.toISOString(),
  };
}

export async function listLocations(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const [locations, total] = await Promise.all([
    prisma.location.findMany({
      where: { businessId: ctx.businessId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
      select: {
        id: true,
        name: true,
        type: true,
        address: true,
        active: true,
        createdAt: true,
      },
    }),
    prisma.location.count({
      where: { businessId: ctx.businessId },
    }),
  ]);

  return paginatedResponse(locations.map(toDTO), page, pageSize, total);
}

export async function createLocation(
  ctx: TenantCtx,
  input: CreateLocationInput
): Promise<LocationDTO> {
  const existing = await prisma.location.findFirst({
    where: {
      businessId: ctx.businessId,
      name: { equals: input.name, mode: 'insensitive' },
    },
    select: { id: true },
  });

  if (existing) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 409, 'Location name already exists', {
      name: ['Location name already exists in this business'],
    });
  }

  const location = await prisma.$transaction(async (tx) => {
    const created = await tx.location.create({
      data: {
        businessId: ctx.businessId,
        name: input.name,
        type: input.type,
        address: input.address ?? null,
      },
      select: {
        id: true,
        name: true,
        type: true,
        address: true,
        active: true,
        createdAt: true,
      },
    });

    await createZeroLevelsForLocation(tx, ctx.businessId, created.id);
    await writeAudit(ctx, 'CREATE_LOCATION', 'Location', created.id, tx);

    return created;
  });

  return toDTO(location);
}
