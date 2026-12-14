import { Prisma, type Role } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import { hashPassword, signSession, verifyPassword } from '../../shared/auth';
import type { RequestContext } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { PERMISSIONS, type Permission } from '../../shared/permissions';
import type { LoginInput, RegisterBusinessInput } from './schema';

export function getPermissionsForRole(role: Role): Permission[] {
  return (Object.entries(PERMISSIONS) as Array<[Permission, readonly Role[]]>)
    .filter(([, roles]) => roles.includes(role))
    .map(([permission]) => permission);
}

export async function login(_ctx: RequestContext | null, input: LoginInput) {
  const email = input.email.toLowerCase().trim();

  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      business: {
        select: { id: true, name: true, status: true },
      },
    },
  });

  if (!user || !user.active) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid email or password');
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid email or password');
  }

  if (user.role !== 'SUPER_ADMIN' && user.business?.status !== 'ACTIVE') {
    throw new AppError(ERROR_CODES.BUSINESS_NOT_ACTIVE, 403, 'Business account is not active');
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

export async function getMe(ctx: RequestContext) {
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

export async function registerBusiness(
  _ctx: RequestContext | null,
  input: RegisterBusinessInput
) {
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
          name: input.name,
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
      throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Email already registered', {
        email: ['Email is already in use'],
      });
    }
    throw err;
  }
}

