import type { Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { paginatedResponse, parsePagination } from '../../shared/pagination';
import type { CreateSupplierInput, SupplierDTO, UpdateSupplierInput } from './schema';

const supplierSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  address: true,
  deliveryTimeDays: true,
  createdAt: true,
  updatedAt: true,
} as const;

function toDTO(s: Prisma.SupplierGetPayload<{ select: typeof supplierSelect }>): SupplierDTO {
  return {
    id: s.id,
    name: s.name,
    phone: s.phone,
    email: s.email,
    address: s.address,
    deliveryTimeDays: s.deliveryTimeDays,
    leadTimeDays: s.deliveryTimeDays,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export async function listSuppliers(ctx: TenantCtx, query: Record<string, unknown>) {
  const { page, pageSize, skip, take } = parsePagination(query);
  const q = typeof query.q === 'string' && query.q.trim() ? query.q.trim() : null;

  const where: Prisma.SupplierWhereInput = {
    businessId: ctx.businessId,
    ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
  };

  const [suppliers, total] = await withDbReadRetry(() =>
    Promise.all([
      prisma.supplier.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
        select: supplierSelect,
      }),
      prisma.supplier.count({ where }),
    ])
  );

  return paginatedResponse(suppliers.map(toDTO), page, pageSize, total);
}

export async function getSupplierById(ctx: TenantCtx, id: string): Promise<SupplierDTO> {
  const supplier = await withDbReadRetry(() =>
    prisma.supplier.findFirst({
      where: { id, businessId: ctx.businessId },
      select: supplierSelect,
    })
  );

  if (!supplier) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Supplier not found');
  }

  return toDTO(supplier);
}

export async function createSupplier(
  ctx: TenantCtx,
  input: CreateSupplierInput
): Promise<SupplierDTO> {
  const supplier = await prisma.$transaction(async (tx) => {
    const created = await tx.supplier.create({
      data: {
        businessId: ctx.businessId,
        name: input.name,
        phone: input.phone,
        email: input.email ?? null,
        address: input.address ?? null,
        deliveryTimeDays: input.leadTimeDays ?? input.deliveryTimeDays ?? 0,
      },
      select: supplierSelect,
    });

    await writeAudit(ctx, 'CREATE_SUPPLIER', 'Supplier', created.id, tx);
    return created;
  });

  return toDTO(supplier);
}

export async function updateSupplier(
  ctx: TenantCtx,
  id: string,
  input: UpdateSupplierInput
): Promise<SupplierDTO> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.supplier.findFirst({
      where: { id, businessId: ctx.businessId },
      select: { id: true },
    });

    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Supplier not found');
    }

    const updated = await tx.supplier.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.leadTimeDays !== undefined || input.deliveryTimeDays !== undefined
          ? { deliveryTimeDays: input.leadTimeDays ?? input.deliveryTimeDays }
          : {}),
      },
      select: supplierSelect,
    });

    await writeAudit(ctx, 'UPDATE_SUPPLIER', 'Supplier', id, tx);
    return toDTO(updated);
  });
}

