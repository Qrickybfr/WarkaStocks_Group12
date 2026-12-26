import type { Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { CreateCustomerInput, CustomerDTO, UpdateCustomerInput } from './schema';

function toDTO(c: {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  createdAt: Date;
  updatedAt: Date;
}): CustomerDTO {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    email: c.email,
    address: c.address,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

export async function listCustomers(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;

  const where: Prisma.CustomerWhereInput = {
    businessId: ctx.businessId,
    ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
  };

  const [customers, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.customer.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: {
          id: true,
          name: true,
          phone: true,
          email: true,
          address: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      prisma.customer.count({ where }),
    ])
  );

  return paginatedResponse(customers.map(toDTO), page, pageSize, total);
}

export async function getCustomerById(ctx: TenantCtx, id: string): Promise<CustomerDTO> {
  const customer = await withDbReadRetry(() =>
    prisma.customer.findFirst({
      where: { id, businessId: ctx.businessId },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        address: true,
        createdAt: true,
        updatedAt: true,
      },
    })
  );

  if (!customer) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Customer not found');
  }

  return toDTO(customer);
}

export async function createCustomer(
  ctx: TenantCtx,
  input: CreateCustomerInput
): Promise<CustomerDTO> {
  const customer = await prisma.$transaction(async (tx) => {
    const created = await tx.customer.create({
      data: {
        businessId: ctx.businessId,
        name: input.name,
        phone: input.phone,
        email: input.email ?? null,
        address: input.address ?? null,
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        address: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await writeAudit(ctx, 'CREATE_CUSTOMER', 'Customer', created.id, tx);
    return created;
  });

  return toDTO(customer);
}

export async function updateCustomer(
  ctx: TenantCtx,
  id: string,
  input: UpdateCustomerInput
): Promise<CustomerDTO> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.customer.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Customer not found');
    }

    const updated = await tx.customer.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
      },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        address: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    await writeAudit(ctx, 'UPDATE_CUSTOMER', 'Customer', id, tx);
    return toDTO(updated);
  });
}

