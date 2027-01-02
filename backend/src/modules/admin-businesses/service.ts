import { randomBytes } from 'node:crypto';
import type {
  ApplicationStatus,
  BusinessStatus,
  PasswordResetStatus,
  Prisma,
} from '@prisma/client';
import { deletionDate } from '../../jobs/purgeClosedBusinesses';
import { writeAudit } from '../../shared/audit';
import { hashPassword } from '../../shared/auth';
import type { Ctx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type {
  AdminBusinessDTO,
  AdminBusinessListItemDTO,
  AdminDashboardDTO,
  BusinessApplicationDTO,
  CloseBusinessInput,
  PasswordResetRequestDTO,
  RejectPasswordResetInput,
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

  const [businesses, total] = await withDbReadRetry(() =>
    Promise.all([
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
          closedAt: true,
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
    ])
  );

  const items: AdminBusinessListItemDTO[] = businesses.map((b) => ({
    id: b.id,
    name: b.name,
    status: b.status,
    phone: b.phone,
    address: b.address,
    createdAt: b.createdAt.toISOString(),
    deletionDate: b.closedAt ? deletionDate(b.closedAt).toISOString() : null,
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
      // Reactivating also cancels a planned deletion.
      data: { status: rule.to, closedAt: null, closedBy: null },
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

    await writeAudit({ ...ctx, businessId }, rule.auditAction, 'Business', businessId, tx);
    return readBusiness(tx, businessId);
  });
}

async function readBusiness(
  tx: Prisma.TransactionClient,
  id: string
): Promise<AdminBusinessDTO> {
  const { closedAt, createdAt, ...business } = await tx.business.findUniqueOrThrow({
    where: { id },
    select: {
      id: true,
      name: true,
      status: true,
      phone: true,
      address: true,
      createdAt: true,
      closedAt: true,
    },
  });
  return {
    ...business,
    createdAt: createdAt.toISOString(),
    deletionDate: closedAt ? deletionDate(closedAt).toISOString() : null,
  };
}

/** Ends the account: nobody can sign in, and its data is deleted after the waiting time. */
export async function closeBusiness(
  ctx: Ctx,
  businessId: string,
  input: CloseBusinessInput
): Promise<AdminBusinessDTO> {
  return prisma.$transaction(async (tx) => {
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: { name: true },
    });
    if (!business) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Business not found');
    }
    if (business.name.trim() !== input.confirmName) {
      throw new AppError(
        ERROR_CODES.VALIDATION_FAILED,
        400,
        'The name does not match. Type the business name exactly as shown.'
      );
    }
    const closed = await tx.business.updateMany({
      where: { id: businessId, status: { in: ['ACTIVE', 'SUSPENDED'] }, closedAt: null },
      data: { status: 'SUSPENDED', closedAt: new Date(), closedBy: ctx.userId },
    });
    if (closed.count === 0) {
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Only an active or suspended business can be closed'
      );
    }
    await tx.businessApplication.updateMany({
      where: { businessId },
      data: { status: 'SUSPENDED' },
    });
    await writeAudit({ ...ctx, businessId }, 'CLOSE_BUSINESS', 'Business', businessId, tx);
    return readBusiness(tx, businessId);
  });
}

export async function getAdminDashboard(_ctx: Ctx): Promise<AdminDashboardDTO> {
  const [groupedCounts, recentApps, dailyRows] = await withDbReadRetry(() =>
    Promise.all([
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
    ])
  );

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

function generateAdminTempPassword(): string {
  return `Warka#${randomBytes(6).toString('hex')}!9A`;
}

const PASSWORD_RESET_SELECT = {
  id: true,
  requestCode: true,
  status: true,
  requestedAt: true,
  reviewedAt: true,
  expiresAt: true,
  completedAt: true,
  note: true,
  business: { select: { name: true } },
  user: { select: { name: true, email: true } },
} as const;

type SelectedPasswordReset = Prisma.PasswordResetRequestGetPayload<{
  select: typeof PASSWORD_RESET_SELECT;
}>;

function toPasswordResetDTO(r: SelectedPasswordReset, now = new Date()): PasswordResetRequestDTO {
  return {
    id: r.id,
    requestCode: r.requestCode,
    businessName: r.business.name,
    ownerName: r.user.name,
    ownerEmail: r.user.email,
    requestedAt: r.requestedAt.toISOString(),
    status: r.status === 'APPROVED' && r.expiresAt && r.expiresAt < now ? 'EXPIRED' : r.status,
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    expiresAt: r.expiresAt?.toISOString() ?? null,
    completedAt: r.completedAt?.toISOString() ?? null,
    note: r.note,
  };
}

export async function listPasswordResetRequests(_ctx: Ctx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);
  const status =
    typeof query.status === 'string' && query.status
      ? (query.status as PasswordResetStatus)
      : undefined;

  const where: Prisma.PasswordResetRequestWhereInput = status ? { status } : {};

  const [rows, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.passwordResetRequest.findMany({
        where,
        orderBy: [{ requestedAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: PASSWORD_RESET_SELECT,
      }),
      prisma.passwordResetRequest.count({ where }),
    ])
  );

  const now = new Date();
  const items = rows.map((r) => toPasswordResetDTO(r, now));

  return paginatedResponse(items, page, pageSize, total);
}

export async function approvePasswordResetRequest(
  ctx: Ctx,
  requestId: string
): Promise<{ request: PasswordResetRequestDTO; temporaryPassword: string; expiresAt: string }> {
  const temporaryPassword = generateAdminTempPassword();
  const passwordHash = await hashPassword(temporaryPassword);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const request = await prisma.$transaction(async (tx) => {
    const updated = await tx.passwordResetRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: {
        status: 'APPROVED',
        reviewedAt: now,
        reviewedBy: ctx.userId,
        expiresAt,
      },
    });

    if (updated.count === 0) {
      const exists = await tx.passwordResetRequest.findUnique({
        where: { id: requestId },
        select: { id: true },
      });
      if (!exists) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Password reset request not found');
      }
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Password reset request is not pending'
      );
    }

    const reqRow = await tx.passwordResetRequest.findUniqueOrThrow({
      where: { id: requestId },
      select: { ...PASSWORD_RESET_SELECT, userId: true, businessId: true },
    });

    await tx.user.update({
      where: { id: reqRow.userId },
      data: {
        passwordHash,
        mustChangePassword: true,
        tempPasswordExpiresAt: expiresAt,
        sessionsValidAfter: now,
      },
    });

    await writeAudit(
      { ...ctx, businessId: reqRow.businessId },
      'APPROVE_PASSWORD_RESET',
      'PasswordResetRequest',
      requestId,
      tx
    );

    return toPasswordResetDTO(reqRow, now);
  });

  return {
    request,
    temporaryPassword,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function rejectPasswordResetRequest(
  ctx: Ctx,
  requestId: string,
  input: RejectPasswordResetInput
) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const updated = await tx.passwordResetRequest.updateMany({
      where: { id: requestId, status: 'PENDING' },
      data: {
        status: 'REJECTED',
        reviewedAt: now,
        reviewedBy: ctx.userId,
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
    });

    if (updated.count === 0) {
      const exists = await tx.passwordResetRequest.findUnique({
        where: { id: requestId },
        select: { id: true },
      });
      if (!exists) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Password reset request not found');
      }
      throw new AppError(
        ERROR_CODES.INVALID_STATE_TRANSITION,
        409,
        'Password reset request is not pending'
      );
    }

    const reqRow = await tx.passwordResetRequest.findUniqueOrThrow({
      where: { id: requestId },
      select: {
        id: true,
        requestCode: true,
        businessId: true,
        status: true,
        requestedAt: true,
        reviewedAt: true,
        expiresAt: true,
        completedAt: true,
        note: true,
        business: { select: { name: true } },
        user: { select: { name: true, email: true } },
      },
    });

    await writeAudit(
      { ...ctx, businessId: reqRow.businessId },
      'REJECT_PASSWORD_RESET',
      'PasswordResetRequest',
      requestId,
      tx
    );

    return {
      id: reqRow.id,
      requestCode: reqRow.requestCode,
      businessName: reqRow.business.name,
      ownerName: reqRow.user.name,
      ownerEmail: reqRow.user.email,
      requestedAt: reqRow.requestedAt.toISOString(),
      status: reqRow.status,
      reviewedAt: reqRow.reviewedAt ? reqRow.reviewedAt.toISOString() : null,
      expiresAt: reqRow.expiresAt ? reqRow.expiresAt.toISOString() : null,
      completedAt: reqRow.completedAt ? reqRow.completedAt.toISOString() : null,
      note: reqRow.note,
    };
  });
}

