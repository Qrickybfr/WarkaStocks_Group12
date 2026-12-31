import { deleteHistory } from '../../shared/history';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  const existing = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  const isSafeTestDb = (() => {
    if (!existing) return false;
    try {
      return new URL(existing).pathname.replace(/^\//, '').endsWith('_test');
    } catch {
      return false;
    }
  })();
  process.env.DATABASE_URL = isSafeTestDb
    ? existing
    : 'postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public';
  process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = process.env.COOKIE_SECRET ?? 'test-cookie-secret-value';
  process.env.FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173';
  process.env.PORT = process.env.PORT ?? '4000';
});

import { prisma } from '../../shared/db';
import { assertTestDatabaseUrl } from './testing/m8-fixture';
import { seedM8Demo } from './testing/seed-m8';
import { createM8TestApp, loginAs } from './testing/test-app';

const app = createM8TestApp();

describe('seedM8Demo', () => {
  const runPrefix = `m8-seed-${Date.now()}-${randomUUID().slice(0, 8)}`;
  let businessId = '';
  let ownerId = '';

  beforeAll(async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL);
    const biz = await prisma.business.create({
      data: { name: `${runPrefix}-demo`, status: 'ACTIVE' },
    });
    businessId = biz.id;
    const owner = await prisma.user.create({
      data: {
        businessId,
        role: 'BUSINESS_ADMIN',
        email: `${runPrefix}-owner@test.local`,
        name: 'Seed Owner',
        passwordHash: 'test-password-hash',
      },
    });
    ownerId = owner.id;
  });

  afterAll(async () => {
    if (!businessId) return;
    await prisma.salesOrderItem.deleteMany({ where: { businessId } });
    await prisma.salesOrder.deleteMany({ where: { businessId } });
    await prisma.customer.deleteMany({ where: { businessId } });
    await deleteHistory((tx) => tx.stockMovement.deleteMany({ where: { businessId } }));
    await prisma.stockLevel.deleteMany({ where: { businessId } });
    await prisma.product.deleteMany({ where: { businessId } });
    await prisma.category.deleteMany({ where: { businessId } });
    await prisma.location.deleteMany({ where: { businessId } });
    await prisma.user.deleteMany({ where: { businessId } });
    await prisma.business.deleteMany({ where: { id: businessId } });
  });

  it('is idempotent, populates low-stock dashboard items, and stays reconcile-consistent', async () => {
    await seedM8Demo(prisma, { businessIds: [businessId] });

    const countsAfterFirst = await Promise.all([
      prisma.product.count({ where: { businessId } }),
      prisma.stockLevel.count({ where: { businessId } }),
      prisma.stockMovement.count({ where: { businessId } }),
      prisma.customer.count({ where: { businessId } }),
      prisma.salesOrder.count({ where: { businessId } }),
      prisma.salesOrderItem.count({ where: { businessId } }),
    ]);

    // Second run must add zero rows
    await seedM8Demo(prisma, { businessIds: [businessId] });

    const countsAfterSecond = await Promise.all([
      prisma.product.count({ where: { businessId } }),
      prisma.stockLevel.count({ where: { businessId } }),
      prisma.stockMovement.count({ where: { businessId } }),
      prisma.customer.count({ where: { businessId } }),
      prisma.salesOrder.count({ where: { businessId } }),
      prisma.salesOrderItem.count({ where: { businessId } }),
    ]);
    expect(countsAfterSecond).toEqual(countsAfterFirst);

    // Every seeded product must reconcile: SUM(StockMovement.amount) == SUM(StockLevel.quantity)
    const products = (await prisma.product.findMany({
      where: { businessId },
      select: { id: true, sku: true },
    })) as Array<{ id: string; sku: string }>;
    expect(products.length).toBe(3);

    for (const product of products) {
      const [levelAgg, moveAgg] = await Promise.all([
        prisma.stockLevel.aggregate({
          where: { businessId, productId: product.id },
          _sum: { quantity: true },
        }),
        prisma.stockMovement.aggregate({
          where: { businessId, productId: product.id, type: 'RECEIPT' },
          _sum: { amount: true },
        }),
      ]);
      expect(moveAgg._sum.amount ?? 0).toBe(levelAgg._sum.quantity ?? 0);
    }

    // Dashboard shows non-empty revenue, pending orders, and low-stock products
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', { businessId, userId: ownerId });
    const res = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Cookie', cookieHeader);
    expect(res.status).toBe(200);
    expect(res.body.lowStockCount).toBe(3);
    expect(res.body.completedOrders).toBe(2);
    expect(res.body.pendingOrders).toBe(2);
    expect(Number(res.body.totalSales)).toBeGreaterThan(0);
  });
});
