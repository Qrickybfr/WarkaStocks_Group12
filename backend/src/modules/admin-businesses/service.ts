import type { ApplicationStatus, BusinessStatus, Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { Ctx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type {
  AdminBusinessDTO,
  AdminBusinessListItemDTO,
  AdminDashboardDTO,
  BusinessApplicationDTO,
} from './schema';

export type BusinessTransitionAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

const TRANSITIONS: Record<
  BusinessTransitionAction,
  {
    from: BusinessStatus;
    to: BusinessStatus;
    appStatus: ApplicationStatus;
    auditAction: string;
  }
> = {
  approve: {
    from: 'PENDING',
    to: 'ACTIVE',
    appStatus: 'APPROVED',
    auditAction: 'APPROVE_BUSINESS',
  },
  reject: {
    from: 'PENDING',
    to: 'REJECTED',
    appStatus: 'REJECTED',
    auditAction: 'REJECT_BUSINESS',
  },
  suspend: {
    from: 'ACTIVE',
    to: 'SUSPENDED',
    appStatus: 'SUSPENDED',
    auditAction: 'SUSPEND_BUSINESS',
  },
  reactivate: {
    from: 'SUSPENDED',
    to: 'ACTIVE',
    appStatus: 'APPROVED',
    auditAction: 'REACTIVATE_BUSINESS',
  },
};

function toApplicationDTO(app: {
  id: string;
  businessId: string;
  applicationCode: string;
  submittedAt: Date;
  status: ApplicationStatus;
  flagged: boolean;
  firstName: string;
  lastName: string;
  workEmail: string;
  countryCode: string;
  phoneNumber: string;
  corporateRole: string;
  nationalId: string;
  legalCompanyName: string;
  companyWebsite: string | null;
  registeredAddress: string;
  city: string;
  country: string;
  tradeLicenseNumber: string | null;
  tradeLicenseExpiry: string | null;
  tradeLicenseFile: Prisma.JsonValue | null;
  digitalSignature: string;
}): BusinessApplicationDTO {
  return {
    id: app.id,
    businessId: app.businessId,
    applicationCode: app.applicationCode,
    submittedAt: app.submittedAt.toISOString(),
    status: app.status,
    flagged: app.flagged,
    firstName: app.firstName,
    lastName: app.lastName,
    workEmail: app.workEmail,
    countryCode: app.countryCode,
    phoneNumber: app.phoneNumber,
    corporateRole: app.corporateRole,
    nationalId: app.nationalId,
    legalCompanyName: app.legalCompanyName,
    companyWebsite: app.companyWebsite,
    registeredAddress: app.registeredAddress,
    city: app.city,
    country: app.country,
    tradeLicenseNumber: app.tradeLicenseNumber,
    tradeLicenseExpiry: app.tradeLicenseExpiry,
    tradeLicenseFile: app.tradeLicenseFile,
    digitalSignature: app.digitalSignature,
  };
}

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
        phone: true,
        address: true,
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
        application: true,
      },
    }),
    prisma.business.count({ where }),
  ]);

  const items: AdminBusinessListItemDTO[] = businesses.map((b) => ({
    id: b.id,
    name: b.name,
    status: b.status,
    phone: b.phone,
    address: b.address,
    createdAt: b.createdAt.toISOString(),
    ownerName: b.users[0]?.name ?? null,
    ownerEmail: b.users[0]?.email ?? null,
    application: b.application ? toApplicationDTO(b.application) : null,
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
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        `Cannot ${action} business from its current status`
      );
    }

    await tx.businessApplication.updateMany({
      where: { businessId },
      data: { status: rule.appStatus },
    });

    const business = await tx.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { id: true, name: true, status: true, phone: true, address: true, createdAt: true },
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
      phone: business.phone,
      address: business.address,
      createdAt: business.createdAt.toISOString(),
    };
  });
}

export async function getAdminDashboard(_ctx: Ctx): Promise<AdminDashboardDTO> {
  const [groupedCounts, recentApps, dailyRows] = await Promise.all([
    prisma.business.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.businessApplication.findMany({
      orderBy: [{ flagged: 'desc' }, { submittedAt: 'desc' }],
      take: 10,
    }),
    prisma.$queryRaw<Array<{ date: string; count: number }>>`
      SELECT TO_CHAR(DATE_TRUNC('day', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "date",
             COUNT(*)::int AS "count"
      FROM "Business"
      WHERE "createdAt" >= NOW() - INTERVAL '30 days'
      GROUP BY 1
      ORDER BY 1 ASC
    `,
  ]);

  const countByStatus: Record<BusinessStatus, number> = {
    PENDING: 0,
    ACTIVE: 0,
    SUSPENDED: 0,
    REJECTED: 0,
  };
  for (const row of groupedCounts) {
    countByStatus[row.status] = row._count._all;
  }

  const totalBusinesses =
    countByStatus.PENDING +
    countByStatus.ACTIVE +
    countByStatus.SUSPENDED +
    countByStatus.REJECTED;

  return {
    counts: {
      totalBusinesses,
      pendingApplications: countByStatus.PENDING,
      approvedBusinesses: countByStatus.ACTIVE,
      suspendedBusinesses: countByStatus.SUSPENDED,
    },
    applications: recentApps.map(toApplicationDTO),
    registrationsByDay: dailyRows.map((r) => ({
      date: r.date,
      count: Number(r.count),
    })),
  };
}

