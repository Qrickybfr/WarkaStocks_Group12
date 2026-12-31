import { randomBytes } from 'node:crypto';
import { Prisma, type Role } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import { hashPassword, verifyPassword } from '../../shared/auth';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { CreateUserInput, UpdateUserRoleInput, UserDTO } from './schema';

const USER_SELECT = {
  id: true,
  businessId: true,
  locationId: true,
  name: true,
  email: true,
  role: true,
  roles: true,
  active: true,
  mustChangePassword: true,
  createdAt: true,
} as const;

function toDTO(user: {
  id: string;
  businessId: string | null;
  locationId: string | null;
  name: string;
  email: string;
  role: string;
  roles: Role[];
  active: boolean;
  mustChangePassword: boolean;
  createdAt: Date;
}): UserDTO {
  return {
    id: user.id,
    businessId: user.businessId,
    locationId: user.locationId,
    name: user.name,
    email: user.email,
    role: user.role,
    roles: user.roles.length > 0 ? user.roles : [user.role],
    isActive: user.active,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt.toISOString(),
  };
}

function resolveStaffRoles(
  role?: 'STOREKEEPER' | 'SALES_REP',
  roles?: Array<'STOREKEEPER' | 'SALES_REP'>
): { role: 'STOREKEEPER' | 'SALES_REP'; roles: Array<'STOREKEEPER' | 'SALES_REP'> } {
  if (roles && roles.length > 0) {
    const deduped = Array.from(new Set(roles));
    return { role: deduped[0]!, roles: deduped };
  }
  const single = role ?? 'STOREKEEPER';
  return { role: single, roles: [single] };
}

function generateTempPassword(): string {
  return `Wrk#${randomBytes(6).toString('hex')}A1!`;
}

async function resolveDefaultLocationId(
  tx: Prisma.TransactionClient,
  businessId: string,
  requestedLocationId?: string
): Promise<string | null> {
  if (requestedLocationId) {
    const loc = await tx.location.findFirst({
      where: { id: requestedLocationId, businessId },
      select: { id: true, active: true },
    });
    if (!loc) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
    }
    if (loc.active) {
      return loc.id;
    }
  }

  const firstActive = await tx.location.findFirst({
    where: { businessId, active: true },
    orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
    select: { id: true },
  });

  return firstActive?.id ?? null;
}

export async function listUsers(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const [users, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.user.findMany({
        where: { businessId: ctx.businessId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: USER_SELECT,
      }),
      prisma.user.count({
        where: { businessId: ctx.businessId },
      }),
    ])
  );

  return paginatedResponse(users.map(toDTO), page, pageSize, total);
}

export async function createUser(
  ctx: TenantCtx,
  input: CreateUserInput
): Promise<{ user: UserDTO; temporaryPassword: string }> {
  const email = input.email.toLowerCase().trim();
  const temporaryPassword = generateTempPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  try {
    const user = await prisma.$transaction(async (tx) => {
      const locationId = await resolveDefaultLocationId(tx, ctx.businessId, input.locationId);
      const resolvedRoles = resolveStaffRoles(input.role, input.roles);

      const created = await tx.user.create({
        data: {
          businessId: ctx.businessId,
          locationId,
          name: input.name,
          email,
          passwordHash,
          role: resolvedRoles.role,
          roles: resolvedRoles.roles,
          mustChangePassword: true,
        },
        select: USER_SELECT,
      });

      await writeAudit(ctx, 'CREATE_USER', 'User', created.id, tx, {
        roles: resolvedRoles.roles,
        locationId,
      });
      return created;
    });

    return { user: toDTO(user), temporaryPassword };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      const colleague = await prisma.user.findFirst({
        where: { email, businessId: ctx.businessId },
        select: { id: true },
      });
      throw new AppError(
        ERROR_CODES.DUPLICATE_EMAIL,
        409,
        colleague
          ? 'This person already has an account. Edit it to add another role; they keep one login.'
          : 'Email is already registered'
      );
    }
    throw err;
  }
}

export async function updateUserRole(
  ctx: TenantCtx,
  id: string,
  input: UpdateUserRoleInput
): Promise<UserDTO> {
  const hasRoleChange = input.role !== undefined || input.roles !== undefined;
  if (id === ctx.userId && (hasRoleChange || input.isActive === false)) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Cannot change your own role or deactivate yourself');
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true, role: true, roles: true },
    });

    if (!target) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
    }

    if (target.role === 'BUSINESS_ADMIN' && (hasRoleChange || input.isActive === false)) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Cannot modify the owner account role or status');
    }

    if (input.locationId) {
      const loc = await tx.location.findFirst({
        where: { id: input.locationId, businessId: ctx.businessId },
        select: { id: true, active: true },
      });
      if (!loc) {
        throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Location not found');
      }
      if (!loc.active) {
        throw new AppError(ERROR_CODES.VALIDATION_FAILED, 400, 'Cannot assign user to an inactive location');
      }
    }

    const resolvedRoles = hasRoleChange ? resolveStaffRoles(input.role, input.roles) : null;

    const updated = await tx.user.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(resolvedRoles ? { role: resolvedRoles.role, roles: resolvedRoles.roles } : {}),
        ...(input.isActive !== undefined ? { active: input.isActive } : {}),
        ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
      },
      select: USER_SELECT,
    });

    const auditAction =
      input.isActive === false
        ? 'DEACTIVATE_USER'
        : hasRoleChange
          ? 'UPDATE_USER_ROLE'
          : 'UPDATE_USER';
    await writeAudit(ctx, auditAction, 'User', id, tx, {
      ...(resolvedRoles ? { fromRoles: target.roles, toRoles: resolvedRoles.roles } : {}),
      ...(input.isActive !== undefined ? { active: input.isActive } : {}),
      ...(input.locationId !== undefined ? { locationId: input.locationId } : {}),
    });
    return toDTO(updated);
  });
}

export async function deactivateUser(ctx: TenantCtx, id: string): Promise<UserDTO> {
  if (id === ctx.userId) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Cannot deactivate your own account');
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true, role: true },
    });

    if (!target) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
    }

    if (target.role === 'BUSINESS_ADMIN') {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Cannot deactivate the owner account');
    }

    const updated = await tx.user.update({
      where: { id },
      data: { active: false },
      select: USER_SELECT,
    });

    await writeAudit(ctx, 'DEACTIVATE_USER', 'User', id, tx);
    return toDTO(updated);
  });
}

export async function resetUserPassword(
  ctx: TenantCtx,
  id: string
): Promise<{ temporaryPassword: string }> {
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true, role: true, active: true, passwordHash: true },
    });

    if (!target) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
    }

    if (target.role === 'BUSINESS_ADMIN' || !target.active) {
      throw new AppError(
        ERROR_CODES.FORBIDDEN,
        403,
        'Cannot reset password for owner or inactive user'
      );
    }

    let temporaryPassword = generateTempPassword();
    while (await verifyPassword(target.passwordHash, temporaryPassword)) {
      temporaryPassword = generateTempPassword();
    }

    const passwordHash = await hashPassword(temporaryPassword);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    await tx.user.update({
      where: { id },
      data: {
        passwordHash,
        mustChangePassword: true,
        tempPasswordExpiresAt: expiresAt,
        sessionsValidAfter: now,
      },
    });

    await writeAudit(ctx, 'RESET_USER_PASSWORD', 'User', id, tx);
    return { temporaryPassword };
  });
}
