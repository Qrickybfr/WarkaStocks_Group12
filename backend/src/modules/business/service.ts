import type { Prisma } from '@prisma/client';
import { writeAudit } from '../../shared/audit';
import type { TenantCtx } from '../../shared/context';
import { prisma, withDbReadRetry } from '../../shared/db';
import { AppError, ERROR_CODES } from '../../shared/errors';
import {
  DEFAULT_INVENTORY_SETTINGS,
  DEFAULT_RESTOCK_SETTINGS,
  inventorySettingsSchema,
  restockSettingsSchema,
  type BusinessProfileDTO,
  type InventorySettingsDTO,
  type UpdateBusinessProfileInput,
  type UpdateInventorySettingsInput,
} from './schema';

function toJsonObject(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

function toInventorySettingsDTO(row: {
  defaultReorderPoint: number;
  defaultUnit: string;
  lowStockAlertsEnabled: boolean;
  restockSettings: unknown;
  holidays: unknown;
}): InventorySettingsDTO {
  return inventorySettingsSchema.parse({
    defaultReorderPoint: row.defaultReorderPoint,
    defaultUnit: row.defaultUnit,
    lowStockAlertsEnabled: row.lowStockAlertsEnabled,
    restockSettings: {
      ...DEFAULT_RESTOCK_SETTINGS,
      ...toJsonObject(row.restockSettings),
    },
    holidays: Array.isArray(row.holidays) ? row.holidays : [],
  });
}

export async function getBusinessProfile(ctx: TenantCtx): Promise<BusinessProfileDTO> {
  const business = await withDbReadRetry(() =>
    prisma.business.findUnique({
      where: { id: ctx.businessId },
      select: {
        name: true,
        phone: true,
        address: true,
        users: {
          where: { role: 'BUSINESS_ADMIN' },
          orderBy: { createdAt: 'asc' },
          take: 1,
          select: { name: true, email: true },
        },
      },
    })
  );

  if (!business) {
    throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Business not found');
  }

  return {
    name: business.name,
    phone: business.phone,
    address: business.address,
    ownerName: business.users[0]?.name ?? null,
    ownerEmail: business.users[0]?.email ?? null,
  };
}

export async function updateBusinessProfile(
  ctx: TenantCtx,
  input: UpdateBusinessProfileInput
): Promise<BusinessProfileDTO> {
  await prisma.$transaction(async (tx) => {
    await tx.business.update({
      where: { id: ctx.businessId },
      data: {
        name: input.name,
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
      },
    });

    await writeAudit(ctx, 'UPDATE_BUSINESS_PROFILE', 'Business', ctx.businessId, tx);
  });

  return getBusinessProfile(ctx);
}

export async function getInventorySettings(ctx: TenantCtx): Promise<InventorySettingsDTO> {
  const row = await withDbReadRetry(() =>
    prisma.businessSetting.findUnique({
      where: { businessId: ctx.businessId },
      select: {
        defaultReorderPoint: true,
        defaultUnit: true,
        lowStockAlertsEnabled: true,
        restockSettings: true,
        holidays: true,
      },
    })
  );

  if (!row) {
    return inventorySettingsSchema.parse(DEFAULT_INVENTORY_SETTINGS);
  }

  return toInventorySettingsDTO(row);
}

export async function updateInventorySettings(
  ctx: TenantCtx,
  input: UpdateInventorySettingsInput
): Promise<InventorySettingsDTO> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.businessSetting.findUnique({
      where: { businessId: ctx.businessId },
      select: {
        id: true,
        defaultReorderPoint: true,
        defaultUnit: true,
        lowStockAlertsEnabled: true,
        restockSettings: true,
        holidays: true,
      },
    });

    const currentRestock = {
      ...DEFAULT_RESTOCK_SETTINGS,
      ...toJsonObject(existing?.restockSettings),
    };

    const nextRestock = restockSettingsSchema.parse({
      ...currentRestock,
      ...(input.restockSettings ?? {}),
    });

    const nextPayload = inventorySettingsSchema.parse({
      defaultReorderPoint:
        input.defaultReorderPoint ??
        existing?.defaultReorderPoint ??
        DEFAULT_INVENTORY_SETTINGS.defaultReorderPoint,
      defaultUnit:
        input.defaultUnit ?? existing?.defaultUnit ?? DEFAULT_INVENTORY_SETTINGS.defaultUnit,
      lowStockAlertsEnabled:
        input.lowStockAlertsEnabled ??
        existing?.lowStockAlertsEnabled ??
        DEFAULT_INVENTORY_SETTINGS.lowStockAlertsEnabled,
      restockSettings: nextRestock,
      holidays:
        input.holidays ??
        (Array.isArray(existing?.holidays) ? existing.holidays : DEFAULT_INVENTORY_SETTINGS.holidays),
    });

    const saved = await tx.businessSetting.upsert({
      where: { businessId: ctx.businessId },
      create: {
        businessId: ctx.businessId,
        defaultReorderPoint: nextPayload.defaultReorderPoint,
        defaultUnit: nextPayload.defaultUnit,
        lowStockAlertsEnabled: nextPayload.lowStockAlertsEnabled,
        restockSettings: nextPayload.restockSettings as Prisma.InputJsonValue,
        holidays: nextPayload.holidays as Prisma.InputJsonValue,
      },
      update: {
        defaultReorderPoint: nextPayload.defaultReorderPoint,
        defaultUnit: nextPayload.defaultUnit,
        lowStockAlertsEnabled: nextPayload.lowStockAlertsEnabled,
        restockSettings: nextPayload.restockSettings as Prisma.InputJsonValue,
        holidays: nextPayload.holidays as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        defaultReorderPoint: true,
        defaultUnit: true,
        lowStockAlertsEnabled: true,
        restockSettings: true,
        holidays: true,
      },
    });

    await writeAudit(ctx, 'UPDATE_INVENTORY_SETTINGS', 'BusinessSetting', saved.id, tx);

    return toInventorySettingsDTO(saved);
  });
}
