import { randomBytes } from 'node:crypto';
import { Prisma, type BusinessStatus, type Role } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import { hashPassword, signSession, verifyPassword } from '../../shared/auth';
import type { Ctx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { logger } from '../../shared/http/logger';
import { PERMISSIONS, type Permission } from '../../shared/permissions';
import type {
  ChangePasswordInput,
  ChangeTempPasswordInput,
  LoginInput,
  PasswordResetRequestInput,
  RegisterBusinessInput,
  SwitchRoleInput,
} from './schema';

function getAllowedRolesForUser(user: { role: Role; roles: Role[] }): Role[] {
  if (user.role === 'SUPER_ADMIN') return ['SUPER_ADMIN'];
  if (user.role === 'BUSINESS_ADMIN') {
    return ['BUSINESS_ADMIN', 'STOREKEEPER', 'SALES_REP'];
  }
  return user.roles.length > 0 ? user.roles : [user.role];
}

function isRoleAllowedForUser(user: { role: Role; roles: Role[] }, targetRole: Role): boolean {
  return getAllowedRolesForUser(user).includes(targetRole);
}

function toApiBusiness(
  business: { id: string; name: string; status: BusinessStatus } | null
): { id: string; name: string; status: Exclude<BusinessStatus, 'REJECTED'> } | null {
  if (!business) return null;
  return {
    id: business.id,
    name: business.name,
    status: business.status === 'REJECTED' ? 'SUSPENDED' : business.status,
  };
}

let dummyHashPromise: Promise<string> | null = null;

function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('warka-dummy-timing-password');
  }
  return dummyHashPromise;
}

export function getPermissionsForRole(role: Role): Permission[] {
  return (Object.entries(PERMISSIONS) as Array<[Permission, readonly Role[]]>)
    .filter(([, roles]) => roles.includes(role))
    .map(([permission]) => permission);
}

const ROLE_NAMES: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  BUSINESS_ADMIN: 'Business Owner',
  STOREKEEPER: 'Storekeeper',
  SALES_REP: 'Sales Representative',
};

export async function login(_ctx: Ctx | null, input: LoginInput) {
  const email = input.email.toLowerCase().trim();

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      business: {
        select: { id: true, name: true, status: true },
      },
    },
  });

  const hashToVerify = user ? user.passwordHash : await getDummyHash();
  const valid = await verifyPassword(hashToVerify, input.password);

  if (!user) {
    logger.warn('Sign-in failed for an unknown email');
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Wrong email or password');
  }

  const auditFailure = (reason: string) =>
    writeAudit(
      { businessId: user.businessId, userId: user.id, role: user.role },
      'LOGIN_FAILED',
      'User',
      user.id,
      undefined,
      { reason }
    );

  if (!valid) {
    await auditFailure('WRONG_PASSWORD');
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Wrong email or password');
  }

  if (!user.active) {
    await auditFailure('ACCOUNT_DEACTIVATED');
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Your account has been deactivated');
  }

  if (user.tempPasswordExpiresAt && user.tempPasswordExpiresAt < new Date()) {
    await prisma.passwordResetRequest.updateMany({
      where: { userId: user.id, status: 'APPROVED' },
      data: { status: 'EXPIRED' },
    });
    await auditFailure('TEMPORARY_PASSWORD_EXPIRED');
    throw new AppError(
      ERROR_CODES.UNAUTHENTICATED,
      401,
      'Temporary password expired, request a new one'
    );
  }

  if (user.role !== 'SUPER_ADMIN') {
    const status = user.business?.status;
    if (!status || status === 'SUSPENDED') {
      await auditFailure('BUSINESS_SUSPENDED');
      throw new AppError(ERROR_CODES.BUSINESS_NOT_ACTIVE, 403, 'Your business has been suspended');
    }
  }

  let effectiveRole: Role = user.role;
  if (input.role) {
    if (!isRoleAllowedForUser(user, input.role)) {
      await auditFailure('ROLE_NOT_ALLOWED');
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        403,
        `This is not a ${ROLE_NAMES[input.role]} account. Go back and choose your own role.`
      );
    }
    effectiveRole = input.role;
  }

  let locationId: string | null = user.locationId ?? null;
  if (user.businessId && effectiveRole !== user.role && !locationId) {
    const firstActiveLoc = await prisma.location.findFirst({
      where: { businessId: user.businessId, active: true },
      orderBy: { name: 'asc' },
      select: { id: true },
    });
    locationId = firstActiveLoc?.id ?? null;
  }

  const token = await signSession({
    userId: user.id,
    businessId: user.businessId,
    role: effectiveRole,
  });

  await writeAudit(
    { businessId: user.businessId, userId: user.id, role: effectiveRole },
    'LOGIN',
    'User',
    user.id
  );

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: effectiveRole,
      roles: getAllowedRolesForUser(user),
      businessId: user.businessId,
      locationId,
      mustChangePassword: user.mustChangePassword,
    },
    role: effectiveRole,
    business: toApiBusiness(user.business),
    permissions: getPermissionsForRole(effectiveRole),
  };
}

export async function getMe(ctx: Ctx) {
  const user = await withDbReadRetry(() =>
    prisma.user.findFirst({
      where: {
        id: ctx.userId,
        businessId: ctx.businessId,
      },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        roles: true,
        businessId: true,
        locationId: true,
        mustChangePassword: true,
        business: {
          select: { id: true, name: true, status: true },
        },
      },
    })
  );

  if (!user) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
  }

  let locationId: string | null = user.locationId ?? null;
  if (user.businessId && ctx.role !== user.role && !locationId) {
    const firstActiveLoc = await withDbReadRetry(() =>
      prisma.location.findFirst({
        where: { businessId: user.businessId!, active: true },
        orderBy: { name: 'asc' },
        select: { id: true },
      })
    );
    locationId = firstActiveLoc?.id ?? null;
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: ctx.role,
      roles: getAllowedRolesForUser(user),
      businessId: user.businessId,
      locationId,
      mustChangePassword: user.mustChangePassword,
    },
    role: ctx.role,
    business: toApiBusiness(user.business),
    permissions: getPermissionsForRole(ctx.role),
  };
}

export async function switchRole(ctx: Ctx, input: SwitchRoleInput) {
  const user = await prisma.user.findFirst({
    where: {
      id: ctx.userId,
      businessId: ctx.businessId,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      roles: true,
      active: true,
      businessId: true,
      locationId: true,
      mustChangePassword: true,
      business: {
        select: { id: true, name: true, status: true },
      },
    },
  });

  if (!user || !user.active) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
  }

  if (!isRoleAllowedForUser(user, input.role)) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Cannot switch to requested role');
  }

  let locationId: string | null = user.locationId ?? null;
  if (user.businessId && input.role !== user.role && !locationId) {
    const firstActiveLoc = await prisma.location.findFirst({
      where: { businessId: user.businessId, active: true },
      orderBy: { name: 'asc' },
      select: { id: true },
    });
    locationId = firstActiveLoc?.id ?? null;
  }

  const token = await signSession({
    userId: user.id,
    businessId: user.businessId,
    role: input.role,
  });

  await writeAudit(
    { businessId: user.businessId, userId: user.id, role: input.role },
    `SWITCH_ROLE:${ctx.role}->${input.role}`,
    'User',
    user.id
  );

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: input.role,
      roles: getAllowedRolesForUser(user),
      businessId: user.businessId,
      locationId,
      mustChangePassword: user.mustChangePassword,
    },
    role: input.role,
    business: toApiBusiness(user.business),
    permissions: getPermissionsForRole(input.role),
  };
}

export async function registerBusiness(_ctx: Ctx | null, input: RegisterBusinessInput) {
  const email = input.workEmail.toLowerCase().trim();
  const ownerName = `${input.firstName.trim()} ${input.lastName.trim()}`;
  const businessName = input.legalCompanyName.trim();
  const phone = `${input.countryCode.trim()} ${input.phoneNumber.trim()}`;
  const passwordHash = await hashPassword(input.password);
  const flagged = !input.tradeLicenseNumber?.trim() && !input.tradeLicenseFile;

  try {
    const created = await prisma.$transaction(async (tx) => {
      const seqRows = await tx.$queryRaw<Array<{ seq: bigint }>>`
        SELECT nextval('application_code_seq')::bigint AS seq
      `;
      const seq = Number(seqRows[0]?.seq ?? 1);
      const year = new Date().getUTCFullYear();
      const applicationCode = `#APP-${year}-${String(seq).padStart(4, '0')}`;

      const business = await tx.business.create({
        data: {
          name: businessName,
          status: 'PENDING',
          phone,
          address: input.registeredAddress.trim(),
        },
        select: {
          id: true,
          name: true,
          status: true,
          createdAt: true,
        },
      });

      await tx.location.createMany({
        data: [
          { name: 'Main', type: 'SHOWROOM' as const },
          { name: 'Main Depot', type: 'DEPOT' as const },
        ].map((location) => ({
          ...location,
          businessId: business.id,
          address: input.registeredAddress.trim(),
          phone,
        })),
      });

      const user = await tx.user.create({
        data: {
          businessId: business.id,
          email,
          passwordHash,
          name: ownerName,
          role: 'BUSINESS_ADMIN',
          roles: ['BUSINESS_ADMIN'],
          mustChangePassword: false,
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          businessId: true,
          locationId: true,
          mustChangePassword: true,
        },
      });

      await tx.businessApplication.create({
        data: {
          businessId: business.id,
          applicationCode,
          status: 'AWAITING_REVIEW',
          flagged,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          workEmail: email,
          countryCode: input.countryCode.trim(),
          phoneNumber: input.phoneNumber.trim(),
          corporateRole: input.corporateRole.trim(),
          nationalId: input.nationalId.trim(),
          legalCompanyName: businessName,
          companyWebsite: input.companyWebsite?.trim() || null,
          registeredAddress: input.registeredAddress.trim(),
          city: input.city.trim(),
          country: input.country.trim(),
          tradeLicenseNumber: input.tradeLicenseNumber?.trim() || null,
          tradeLicenseExpiry: input.tradeLicenseExpiry?.trim() || null,
          tradeLicenseFile: input.tradeLicenseFile ?? Prisma.JsonNull,
          digitalSignature: input.digitalSignature.trim(),
        },
      });

      return {
        business: {
          ...business,
          createdAt: business.createdAt.toISOString(),
        },
        user,
        applicationCode,
        flagged,
      };
    });

    const token = await signSession({
      userId: created.user.id,
      businessId: created.business.id,
      role: 'BUSINESS_ADMIN',
    });

    return {
      token,
      business: created.business,
      user: created.user,
      role: 'BUSINESS_ADMIN' as const,
      permissions: getPermissionsForRole('BUSINESS_ADMIN'),
      applicationCode: created.applicationCode,
      flagged: created.flagged,
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(ERROR_CODES.DUPLICATE_EMAIL, 409, 'Email is already registered');
    }
    throw err;
  }
}

export async function changePassword(ctx: Ctx, input: ChangePasswordInput) {
  if (input.newPassword === input.currentPassword) {
    throw new AppError(
      ERROR_CODES.VALIDATION_FAILED,
      400,
      'New password must be different from current password',
      { newPassword: ['New password must be different from current password'] }
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: ctx.userId },
    select: { id: true, businessId: true, role: true, passwordHash: true, active: true },
  });

  if (!user || !user.active) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
  }

  const valid = await verifyPassword(user.passwordHash, input.currentPassword);
  if (!valid) {
    throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Current password is incorrect', {
      currentPassword: ['Current password is incorrect'],
    });
  }

  const newHash = await hashPassword(input.newPassword);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        tempPasswordExpiresAt: null,
        sessionsValidAfter: now,
      },
    });
    await tx.passwordResetRequest.updateMany({
      where: { userId: user.id, status: 'APPROVED' },
      data: { status: 'COMPLETED', completedAt: now },
    });
    await writeAudit(ctx, 'CHANGE_PASSWORD', 'User', user.id, tx);
  });

  const token = await signSession({
    userId: user.id,
    businessId: user.businessId,
    role: ctx.role,
  });

  return { ok: true, token };
}

export async function changeTempPassword(_ctx: Ctx | null, input: ChangeTempPasswordInput) {
  const email = input.email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      businessId: true,
      role: true,
      passwordHash: true,
      active: true,
      tempPasswordExpiresAt: true,
    },
  });

  const hashToVerify = user ? user.passwordHash : await getDummyHash();
  const valid = await verifyPassword(hashToVerify, input.currentTempPassword);

  if (!user || !user.active || !valid) {
    throw new AppError(
      ERROR_CODES.VALIDATION_FAILED,
      400,
      'Invalid email or temporary password',
      { currentTempPassword: ['Invalid email or temporary password'] }
    );
  }

  if (user.tempPasswordExpiresAt && user.tempPasswordExpiresAt < new Date()) {
    await prisma.passwordResetRequest.updateMany({
      where: { userId: user.id, status: 'APPROVED' },
      data: { status: 'EXPIRED' },
    });
    throw new AppError(
      ERROR_CODES.UNAUTHENTICATED,
      401,
      'Temporary password expired, request a new one'
    );
  }

  const newHash = await hashPassword(input.newPassword);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        tempPasswordExpiresAt: null,
        sessionsValidAfter: now,
      },
    });
    await tx.passwordResetRequest.updateMany({
      where: { userId: user.id, status: 'APPROVED' },
      data: { status: 'COMPLETED', completedAt: now },
    });
    await writeAudit(
      { businessId: user.businessId, userId: user.id, role: user.role },
      'CHANGE_TEMP_PASSWORD',
      'User',
      user.id,
      tx
    );
  });

  return { ok: true };
}

export async function requestPasswordReset(input: PasswordResetRequestInput) {
  const email = input.email.toLowerCase().trim();
  const genericResponse = {
    message: 'If an active owner account exists for that email, a password reset request has been submitted.',
  };

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, businessId: true, role: true, active: true },
  });

  if (!user || !user.active || user.role !== 'BUSINESS_ADMIN' || !user.businessId) {
    return genericResponse;
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const requestCode = randomBytes(4).toString('hex').toUpperCase();
    try {
      await prisma.passwordResetRequest.create({
        data: {
          requestCode,
          userId: user.id,
          businessId: user.businessId,
          status: 'PENDING',
        },
      });
      break;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const msg = err.message ?? '';
        if (msg.includes('requestCode')) {
          continue;
        }
        // Partial unique index PasswordResetRequest_one_pending_per_user -> already requested
        return genericResponse;
      }
      throw err;
    }
  }

  return genericResponse;
}
