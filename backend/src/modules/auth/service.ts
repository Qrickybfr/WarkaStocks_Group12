import { Prisma, type BusinessStatus, type Role } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import { hashPassword, signSession, verifyPassword } from '../../shared/auth';
import type { Ctx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { PERMISSIONS, type Permission } from '../../shared/permissions';
import type {
  ChangePasswordInput,
  ChangeTempPasswordInput,
  LoginInput,
  RegisterBusinessInput,
} from './schema';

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

  if (!user || !valid) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Wrong email or password');
  }

  if (!user.active) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Your account has been deactivated');
  }

  if (user.role !== 'SUPER_ADMIN') {
    const status = user.business?.status;
    if (!status || status === 'SUSPENDED') {
      throw new AppError(ERROR_CODES.BUSINESS_NOT_ACTIVE, 403, 'Your business has been suspended');
    }
  }

  let effectiveRole: Role = user.role;
  if (input.role) {
    if (user.role === 'BUSINESS_ADMIN') {
      effectiveRole = input.role;
    } else if (input.role !== user.role) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Cannot switch to requested role');
    }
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
      businessId: true,
      locationId: true,
      mustChangePassword: true,
      business: {
        select: { id: true, name: true, status: true },
      },
    },
  });

  if (!user) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
  }

  let locationId: string | null = user.locationId ?? null;
  if (user.businessId && ctx.role !== user.role && !locationId) {
    const firstActiveLoc = await prisma.location.findFirst({
      where: { businessId: user.businessId, active: true },
      orderBy: { name: 'asc' },
      select: { id: true },
    });
    locationId = firstActiveLoc?.id ?? null;
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: ctx.role,
      businessId: user.businessId,
      locationId,
      mustChangePassword: user.mustChangePassword,
    },
    role: ctx.role,
    business: toApiBusiness(user.business),
    permissions: getPermissionsForRole(ctx.role),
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

      await tx.location.create({
        data: {
          businessId: business.id,
          name: 'Main',
          type: 'SHOWROOM',
          address: input.registeredAddress.trim(),
          phone,
        },
      });

      const user = await tx.user.create({
        data: {
          businessId: business.id,
          email,
          passwordHash,
          name: ownerName,
          role: 'BUSINESS_ADMIN',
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
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash, mustChangePassword: false },
    });
    await writeAudit(ctx, 'CHANGE_PASSWORD', 'User', user.id, tx);
  });

  return { ok: true };
}

export async function changeTempPassword(_ctx: Ctx | null, input: ChangeTempPasswordInput) {
  const email = input.email.toLowerCase().trim();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, businessId: true, role: true, passwordHash: true, active: true },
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

  const newHash = await hashPassword(input.newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash, mustChangePassword: false },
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
