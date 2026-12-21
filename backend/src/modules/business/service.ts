import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import type { BusinessProfileDTO, UpdateBusinessProfileInput } from './schema';

export async function getBusinessProfile(ctx: TenantCtx): Promise<BusinessProfileDTO> {
  const business = await prisma.business.findUnique({
    where: { id: ctx.businessId },
    select: {
      name: true,
      phone: true,
      address: true,
      users: {
        where: { role: 'BUSINESS_ADMIN' },
        orderBy: { createdAt: 'asc' },
        take: 1,
        select: { name: true, email: true },
      },
    },
  });

  if (!business) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Business not found');
  }

  return {
    name: business.name,
    phone: business.phone,
    address: business.address,
    ownerName: business.users[0]?.name ?? null,
    ownerEmail: business.users[0]?.email ?? null,
  };
}

export async function updateBusinessProfile(
  ctx: TenantCtx,
  input: UpdateBusinessProfileInput
): Promise<BusinessProfileDTO> {
  await prisma.$transaction(async (tx) => {
    await tx.business.update({
      where: { id: ctx.businessId },
      data: {
        name: input.name,
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
      },
    });

    await writeAudit(ctx, 'UPDATE_BUSINESS_PROFILE', 'Business', ctx.businessId, tx);
  });

  return getBusinessProfile(ctx);
}

