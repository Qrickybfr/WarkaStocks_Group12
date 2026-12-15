import { Prisma, type BusinessStatus, type Role } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import { hashPassword, signSession, verifyPassword } from '../../shared/auth';
import type { Ctx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { PERMISSIONS, type Permission } from '../../shared/permissions';
import type { LoginInput, RegisterBusinessInput } from './schema';

const BUSINESS_STATUS_MESSAGES: Record<Exclude<BusinessStatus, 'ACTIVE'>, string> = {
  PENDING: 'Your business is waiting for approval',
  SUSPENDED: 'Your business has been suspended',
  REJECTED: 'Your business application was rejected',
};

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

  if (!user || !user.active || !valid) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Wrong email or password');
  }

  if (user.role !== 'SUPER_ADMIN') {
    const status = user.business?.status;
    if (!status || status !== 'ACTIVE') {
      const message =
        status && status in BUSINESS_STATUS_MESSAGES
          ? BUSINESS_STATUS_MESSAGES[status as Exclude<BusinessStatus, 'ACTIVE'>]
          : 'Your business is not active';
      throw new AppError(ERROR_CODES.BUSINESS_NOT_ACTIVE, 403, message);
    }
  }

  const token = await signSession({
    userId: user.id,
    businessId: user.businessId,
    role: user.role,
  });

  await writeAudit(
    { businessId: user.businessId, userId: user.id, role: user.role },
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
      role: user.role,
      businessId: user.businessId,
    },
    role: user.role,
    business: user.business,
    permissions: getPermissionsForRole(user.role),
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
      business: {
        select: { id: true, name: true, status: true },
      },
    },
  });

  if (!user) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      businessId: user.businessId,
    },
    role: user.role,
    business: user.business,
    permissions: getPermissionsForRole(user.role),
  };
}

export async function registerBusiness(_ctx: Ctx | null, input: RegisterBusinessInput) {
  const email = input.email.toLowerCase().trim();
  const passwordHash = await hashPassword(input.password);

  try {
    return await prisma.$transaction(async (tx) => {
      const business = await tx.business.create({
        data: {
          name: input.businessName,
          status: 'PENDING',
        },
        select: {
          id: true,
          name: true,
          status: true,
          createdAt: true,
        },
      });

      const user = await tx.user.create({
        data: {
          businessId: business.id,
          email,
          passwordHash,
          name: input.ownerName,
          role: 'BUSINESS_ADMIN',
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          businessId: true,
        },
      });

      return {
        business: {
          ...business,
          createdAt: business.createdAt.toISOString(),
        },
        user,
      };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(ERROR_CODES.DUPLICATE_EMAIL, 409, 'Email is already registered');
    }
    throw err;
  }
}
