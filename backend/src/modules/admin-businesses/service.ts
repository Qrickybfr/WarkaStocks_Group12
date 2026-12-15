import type { BusinessStatus, Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { Ctx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { AdminBusinessDTO, AdminBusinessListItemDTO } from './schema';

export type BusinessTransitionAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

const TRANSITIONS: Record<
  BusinessTransitionAction,
  { from: BusinessStatus; to: BusinessStatus; auditAction: string }
> = {
  approve: { from: 'PENDING', to: 'ACTIVE', auditAction: 'APPROVE_BUSINESS' },
  reject: { from: 'PENDING', to: 'REJECTED', auditAction: 'REJECT_BUSINESS' },
  suspend: { from: 'ACTIVE', to: 'SUSPENDED', auditAction: 'SUSPEND_BUSINESS' },
  reactivate: { from: 'SUSPENDED', to: 'ACTIVE', auditAction: 'REACTIVATE_BUSINESS' },
};

export async function listBusinesses(
  _ctx: Ctx,
  query: Record<string, unknown>
) {
  const { page, pageSize, skip, take } = parsePagination(query);
  const status =
    typeof query.status === 'string' && query.status
      ? (query.status as BusinessStatus)
      : undefined;

  const where: Prisma.BusinessWhereInput = status ? { status } : {};

  const [businesses, total] = await Promise.all([
    prisma.business.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
      select: {
        id: true,
        name: true,
        status: true,
        createdAt: true,
        users: {
          where: { role: 'BUSINESS_ADMIN' },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: {
            name: true,
            email: true,
          },
        },
      },
    }),
    prisma.business.count({ where }),
  ]);

  const items: AdminBusinessListItemDTO[] = businesses.map((b) => ({
    id: b.id,
    name: b.name,
    status: b.status,
    createdAt: b.createdAt.toISOString(),
    ownerName: b.users[0]?.name ?? null,
    ownerEmail: b.users[0]?.email ?? null,
  }));

  return paginatedResponse(items, page, pageSize, total);
}

export async function transitionBusinessStatus(
  ctx: Ctx,
  businessId: string,
  action: BusinessTransitionAction
): Promise<AdminBusinessDTO> {
  const rule = TRANSITIONS[action];

  return prisma.$transaction(async (tx) => {
    const updated = await tx.business.updateMany({
      where: {
        id: businessId,
        status: rule.from,
      },
      data: {
        status: rule.to,
      },
    });

    if (updated.count === 0) {
      const exists = await tx.business.findUnique({
        where: { id: businessId },
        select: { id: true },
      });

      if (!exists) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Business not found');
      }

      throw new AppError(
        ERROR_CODES.INVALID_STATUS_TRANSITION,
        409,
        `Cannot ${action} business from its current status`
      );
    }

    const business = await tx.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { id: true, name: true, status: true, createdAt: true },
    });

    await writeAudit(
      { ...ctx, businessId },
      rule.auditAction,
      'Business',
      businessId,
      tx
    );

    return {
      id: business.id,
      name: business.name,
      status: business.status,
      createdAt: business.createdAt.toISOString(),
    };
  });
}

