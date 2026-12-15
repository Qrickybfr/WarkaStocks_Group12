import { Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import { hashPassword } from '../../shared/auth';
import type { TenantCtx } from '../../shared/context';
import { prisma } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { CreateUserInput, UpdateUserRoleInput, UserDTO } from './schema';

function toDTO(user: {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  createdAt: Date;
}): UserDTO {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    createdAt: user.createdAt.toISOString(),
  };
}

export async function listUsers(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where: { businessId: ctx.businessId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
      },
    }),
    prisma.user.count({
      where: { businessId: ctx.businessId },
    }),
  ]);

  return paginatedResponse(users.map(toDTO), page, pageSize, total);
}

export async function createUser(ctx: TenantCtx, input: CreateUserInput): Promise<UserDTO> {
  const email = input.email.toLowerCase().trim();
  const passwordHash = await hashPassword(input.password);

  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          businessId: ctx.businessId,
          name: input.name,
          email,
          passwordHash,
          role: input.role,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          active: true,
          createdAt: true,
        },
      });

      await writeAudit(ctx, 'CREATE_USER', 'User', created.id, tx);
      return created;
    });

    return toDTO(user);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(ERROR_CODES.DUPLICATE_EMAIL, 409, 'Email is already registered');
    }
    throw err;
  }
}

export async function updateUserRole(
  ctx: TenantCtx,
  id: string,
  input: UpdateUserRoleInput
): Promise<UserDTO> {
  if (id === ctx.userId && input.role !== undefined) {
    throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Cannot change your own role');
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true, role: true },
    });

    if (!target) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
    }

    if (target.role === 'BUSINESS_ADMIN' && input.role !== undefined) {
      throw new AppError(ERROR_CODES.FORBIDDEN, 403, 'Cannot change the owner account role');
    }

    const updated = await tx.user.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
      },
    });

    await writeAudit(ctx, 'UPDATE_USER_ROLE', 'User', id, tx);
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
      select: { id: true },
    });

    if (!target) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'User not found');
    }

    const updated = await tx.user.update({
      where: { id },
      data: { active: false },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
      },
    });

    await writeAudit(ctx, 'DEACTIVATE_USER', 'User', id, tx);
    return toDTO(updated);
  });
}
