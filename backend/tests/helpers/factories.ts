import { randomUUID } from 'node:crypto';
import type { BusinessStatus, LocationType, Role } from '@prisma/client';
import { hashPassword } from '../../src/shared/auth/password';
import { prisma } from '../../src/shared/db';
import { assertSafeTestDatabaseUrl } from '../../src/shared/dbGuard';

let seq = 0;

function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}-${randomUUID().slice(0, 8)}`;
}

export async function truncateAllTables(): Promise<void> {
  assertSafeTestDatabaseUrl(process.env.DATABASE_URL);
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "RestockRun",
      "RestockDismissal",
      "BusinessSetting",
      "ChatMessage",
      "ChatThread",
      "PasswordResetRequest",
      "BusinessApplication",
      "Counter",
      "IdempotencyKey",
      "AuditLog",
      "PurchaseOrderItem",
      "PurchaseOrder",
      "Supplier",
      "SalesOrderItem",
      "SalesOrder",
      "Customer",
      "StockMovement",
      "StockLevel",
      "Product",
      "Category",
      "Location",
      "User",
      "Business"
    RESTART IDENTITY CASCADE;
  `);
}

export async function createTestBusiness(overrides?: {
  name?: string;
  status?: BusinessStatus;
}) {
  return prisma.business.create({
    data: {
      name: overrides?.name ?? `Test Business ${nextId('biz')}`,
      status: overrides?.status ?? 'ACTIVE',
    },
  });
}

export async function createTestUser(overrides?: {
  businessId?: string | null;
  email?: string;
  password?: string;
  name?: string;
  role?: Role;
  roles?: Role[];
  active?: boolean;
}) {
  const passwordHash = await hashPassword(overrides?.password ?? 'Password123!');
  const primaryRole = overrides?.role ?? 'BUSINESS_ADMIN';
  const roles = overrides?.roles ?? [primaryRole];

  return prisma.user.create({
    data: {
      businessId: overrides?.businessId === undefined ? null : overrides.businessId,
      email: (overrides?.email ?? `${nextId('user')}@test.et`).toLowerCase(),
      passwordHash,
      name: overrides?.name ?? 'Test User',
      role: primaryRole,
      roles,
      active: overrides?.active ?? true,
    },
  });
}

export async function createTestLocation(
  businessId: string,
  overrides?: { name?: string; type?: LocationType; address?: string }
) {
  return prisma.location.create({
    data: {
      businessId,
      name: overrides?.name ?? `Location ${nextId('loc')}`,
      type: overrides?.type ?? 'DEPOT',
      address: overrides?.address ?? 'Addis Ababa',
    },
  });
}

export async function createTestCategory(
  businessId: string,
  overrides?: { name?: string }
) {
  return prisma.category.create({
    data: {
      businessId,
      name: overrides?.name ?? `Category ${nextId('cat')}`,
    },
  });
}

export async function createTestProduct(
  businessId: string,
  categoryId: string,
  overrides?: {
    sku?: string;
    name?: string;
    unit?: string;
    price?: string;
    costPrice?: string;
    reorderPoint?: number;
    deliveryTimeDays?: number;
  }
) {
  return prisma.product.create({
    data: {
      businessId,
      categoryId,
      sku: overrides?.sku ?? nextId('SKU').toUpperCase(),
      name: overrides?.name ?? `Product ${nextId('prod')}`,
      unit: overrides?.unit ?? 'pcs',
      price: overrides?.price ?? '100.00',
      costPrice: overrides?.costPrice ?? '60.00',
      reorderPoint: overrides?.reorderPoint ?? 5,
      deliveryTimeDays: overrides?.deliveryTimeDays ?? 3,
    },
  });
}

export async function createTestCustomer(
  businessId: string,
  overrides?: {
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
  }
) {
  return prisma.customer.create({
    data: {
      businessId,
      name: overrides?.name ?? `Customer ${nextId('cust')}`,
      phone: overrides?.phone ?? '+251911000000',
      email: overrides?.email ?? null,
      address: overrides?.address ?? null,
    },
  });
}

export async function createTestSupplier(
  businessId: string,
  overrides?: {
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    deliveryTimeDays?: number;
  }
) {
  return prisma.supplier.create({
    data: {
      businessId,
      name: overrides?.name ?? `Supplier ${nextId('sup')}`,
      phone: overrides?.phone ?? '+251911111111',
      email: overrides?.email ?? null,
      address: overrides?.address ?? null,
      deliveryTimeDays: overrides?.deliveryTimeDays ?? 3,
    },
  });
}

