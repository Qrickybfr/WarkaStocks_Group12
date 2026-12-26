import type { Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import { createZeroLevelsForLocation } from '../stock/service';
import type { CreateLocationInput, LocationDTO, UpdateLocationInput } from './schema';

const LOCATION_SELECT = {
  id: true,
  name: true,
  type: true,
  address: true,
  phone: true,
  active: true,
  createdAt: true,
} as const;

function toDTO(loc: {
  id: string;
  name: string;
  type: LocationDTO['type'];
  address: string | null;
  phone: string | null;
  active: boolean;
  createdAt: Date;
}): LocationDTO {
  return {
    id: loc.id,
    name: loc.name,
    type: loc.type,
    address: loc.address,
    phone: loc.phone,
    isActive: loc.active,
    createdAt: loc.createdAt.toISOString(),
  };
}

export async function listLocations(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const [locations, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.location.findMany({
        where: { businessId: ctx.businessId },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip,
        take,
        select: LOCATION_SELECT,
      }),
      prisma.location.count({
        where: { businessId: ctx.businessId },
      }),
    ])
  );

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
        phone: input.phone ?? null,
        active: input.isActive ?? true,
      },
      select: LOCATION_SELECT,
    });

    await createZeroLevelsForLocation(tx, ctx.businessId, created.id);
    await writeAudit(ctx, 'CREATE_LOCATION', 'Location', created.id, tx);

    return created;
  });

  return toDTO(location);
}

async function assertCanDeactivateLocation(
  tx: Prisma.TransactionClient,
  businessId: string,
  locationId: string
): Promise<void> {
  const [activeCount, stockWithQty, activeStaffCount] = await Promise.all([
    tx.location.count({
      where: { businessId, active: true },
    }),
    tx.stockLevel.count({
      where: { businessId, locationId, quantity: { gt: 0 } },
    }),
    tx.user.count({
      where: { businessId, locationId, active: true },
    }),
  ]);

  if (activeCount <= 1) {
    throw new AppError(
      ERROR_CODES.VALIDATION_FAILED,
      400,
      'Cannot deactivate the last active location'
    );
  }

  if (stockWithQty > 0) {
    throw new AppError(
      ERROR_CODES.VALIDATION_FAILED,
      400,
      'Transfer all stock out first'
    );
  }

  if (activeStaffCount > 0) {
    throw new AppError(
      ERROR_CODES.VALIDATION_FAILED,
      400,
      'Reassign staff first'
    );
  }
}

export async function updateLocation(
  ctx: TenantCtx,
  id: string,
  input: UpdateLocationInput
): Promise<LocationDTO> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.location.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true, active: true },
    });

    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
    }

    if (input.name !== undefined) {
      const dup = await tx.location.findFirst({
        where: {
          businessId: ctx.businessId,
          id: { not: id },
          name: { equals: input.name, mode: 'insensitive' },
        },
        select: { id: true },
      });

      if (dup) {
        throw new AppError(ERROR_CODES.VALIDATION_FAILED, 409, 'Location name already exists', {
          name: ['Location name already exists in this business'],
        });
      }
    }

    if (input.isActive === false && existing.active) {
      await assertCanDeactivateLocation(tx, ctx.businessId, id);
    }

    const updated = await tx.location.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.isActive !== undefined ? { active: input.isActive } : {}),
      },
      select: LOCATION_SELECT,
    });

    await writeAudit(
      ctx,
      input.isActive === false ? 'DEACTIVATE_LOCATION' : 'UPDATE_LOCATION',
      'Location',
      id,
      tx
    );

    return toDTO(updated);
  });
}

export async function deactivateLocation(ctx: TenantCtx, id: string): Promise<LocationDTO> {
  return updateLocation(ctx, id, { isActive: false });
}
