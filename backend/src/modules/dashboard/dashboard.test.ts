import { deleteHistory } from '../../shared/history';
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
import {
  isOwnerSummary,
  type OwnerDashboardSummary,
  type StockOnlyDashboardSummary,
} from './contract';
import { ACTIVE_PRODUCTS_ONLY, REVENUE_STATUSES } from '../reports/schema';
import {
  assertTestDatabaseUrl,
  seedM8Fixture,
  type M8Fixture,
} from '../reports/testing/m8-fixture';
import { createM8TestApp, loginAs } from '../reports/testing/test-app';

const app = createM8TestApp();
let fixture: M8Fixture;

function expectError(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body.error?.code).toBe(code);
  expect(res.body.error?.message).toEqual(expect.any(String));
  expect(res.body.error).toHaveProperty('details');
}

async function computeDirectStock(businessId: string) {
  const products = await prisma.product.findMany({
    where: { businessId, ...(ACTIVE_PRODUCTS_ONLY ? { active: true } : {}) },
    select: { id: true, costPrice: true, reorderPoint: true },
  });
  const levels = await prisma.stockLevel.findMany({
    where: { businessId, ...(ACTIVE_PRODUCTS_ONLY ? { product: { active: true } } : {}) },
    select: { productId: true, quantity: true },
  });

  const totals = new Map<string, number>();
  for (const level of levels as Array<{ productId: string; quantity: number }>) {
    totals.set(level.productId, (totals.get(level.productId) ?? 0) + level.quantity);
  }

  let stockUnits = 0;
  let stockValueCents = 0n;
  let lowStockCount = 0;
  for (const product of products as Array<{
    id: string;
    costPrice: { toString(): string };
    reorderPoint: number;
  }>) {
    const qty = totals.get(product.id) ?? 0;
    const [whole, frac = ''] = product.costPrice.toString().split('.');
    const costCents = BigInt(whole) * 100n + BigInt(frac.padEnd(2, '0').slice(0, 2));
    stockUnits += qty;
    stockValueCents += BigInt(qty) * costCents;
    if (qty <= product.reorderPoint) {
      lowStockCount += 1;
    }
  }

  return {
    stockUnits,
    stockValue: `${stockValueCents / 100n}.${String(stockValueCents % 100n).padStart(2, '0')}`,
    lowStockCount,
  };
}

describe('GET /api/v1/dashboard/summary', () => {
  beforeAll(async () => {
    fixture = await seedM8Fixture();
  });

  afterAll(async () => {
    await fixture.cleanup();
  });

  it('refuses to run fixture against a non-_test database URL', () => {
    expect(() =>
      assertTestDatabaseUrl('postgresql://warka:pw@localhost:5433/warka_stocks')
    ).toThrow(/_test/);
  });

  it('returns owner totals matching direct database aggregates and per-product low-stock', async () => {
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: fixture.businessA,
      userId: fixture.ownerA.id,
    });
    const res = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(isOwnerSummary(res.body)).toBe(true);
    const typedBody = res.body as OwnerDashboardSummary;
    expect(typedBody satisfies OwnerDashboardSummary).toBeDefined();

    const [revAgg, pendingOrders, totalProducts, directStock] = await Promise.all([
      prisma.salesOrder.aggregate({
        where: { businessId: fixture.businessA, status: { in: [...REVENUE_STATUSES] } },
        _sum: { total: true },
        _count: { _all: true },
      }),
      prisma.salesOrder.count({ where: { businessId: fixture.businessA, status: 'PENDING' } }),
      prisma.product.count({
        where: { businessId: fixture.businessA, ...(ACTIVE_PRODUCTS_ONLY ? { active: true } : {}) },
      }),
      computeDirectStock(fixture.businessA),
    ]);

    expect(res.body).toMatchObject({
      totalSales: revAgg._sum.total?.toFixed(2) ?? '0.00',
      completedOrders: revAgg._count._all,
      pendingOrders,
      totalProducts,
      ...directStock,
    });
    // Low stock products: A-MULTI-LOW (2+2<=5), A-BOUNDARY (5<=5), A-FORMULA (2<=10), A-NO-STOCK (0<=2).
    // A-MULTI-OK (100+3=103>5) is NOT low stock; A-INACTIVE (active:false, qty 50) is excluded.
    expect(res.body.lowStockCount).toBe(4);
    expect(res.body.totalSales).toMatch(/^\d+\.\d{2}$/);
    expect(res.body.stockValue).toMatch(/^\d+\.\d{2}$/);
  });

  it('returns stock-only data with exact keys to Storekeeper (computed from DB)', async () => {
    const { cookieHeader } = await loginAs('STOREKEEPER', {
      businessId: fixture.businessA,
      userId: fixture.storeA.id,
    });
    const res = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Cookie', cookieHeader);

    const expected = await computeDirectStock(fixture.businessA);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(isOwnerSummary(res.body)).toBe(false);
    const typedStock = res.body as StockOnlyDashboardSummary;
    expect(typedStock satisfies StockOnlyDashboardSummary).toBeDefined();
    expect(Object.keys(res.body).sort()).toEqual([
      'lowStockCount',
      'stockUnits',
      'stockValue',
    ]);
    expect(res.body).toEqual(expected);
  });

  it('enforces 401 unauthenticated, 403 for Sales Rep and SUPER_ADMIN, and BUSINESS_NOT_ACTIVE', async () => {
    expectError(await request(app).get('/api/v1/dashboard/summary'), 401, 'UNAUTHENTICATED');

    const sales = await loginAs('SALES_REP', {
      businessId: fixture.businessA,
      userId: fixture.salesA.id,
    });
    expectError(
      await request(app).get('/api/v1/dashboard/summary').set('Cookie', sales.cookieHeader),
      403,
      'FORBIDDEN'
    );

    const admin = await loginAs('SUPER_ADMIN', { userId: fixture.superAdmin.id });
    expectError(
      await request(app).get('/api/v1/dashboard/summary').set('Cookie', admin.cookieHeader),
      403,
      'FORBIDDEN'
    );

    const inactiveOwner = await loginAs('BUSINESS_ADMIN', {
      businessId: fixture.inactiveBusiness,
      userId: fixture.inactiveOwner.id,
    });
    expectError(
      await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Cookie', inactiveOwner.cookieHeader),
      403,
      'BUSINESS_NOT_ACTIVE'
    );

    const inactiveStore = await loginAs('STOREKEEPER', {
      businessId: fixture.inactiveBusiness,
      userId: fixture.inactiveStore.id,
    });
    expectError(
      await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Cookie', inactiveStore.cookieHeader),
      403,
      'BUSINESS_NOT_ACTIVE'
    );
  });

  it('applies Addis Ababa date-only boundaries including 21:30 UTC, last-ms order, and pendingOrders', async () => {
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: fixture.businessA,
      userId: fixture.ownerA.id,
    });

    // 2026-01-11 EAT covers [2026-01-10T21:00:00Z, 2026-01-11T21:00:00Z):
    // Includes A-COMP-2 (21:30Z, 749.50), A-COMP-LAST (20:59:59.999Z, 100.25), and A-PEND-11.
    // Excludes A-COMP-1 (2026-01-10T00:00Z), A-PEND-12 (2026-01-12), A-CONF, and A-CANCEL.
    const res = await request(app)
      .get('/api/v1/dashboard/summary')
      .query({ from: '2026-01-11', to: '2026-01-11' })
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(200);
    expect(res.body.totalSales).toBe('849.75');
    expect(res.body.completedOrders).toBe(2);
    expect(res.body.pendingOrders).toBe(1);
  });

  it('accepts full ISO datetimes with offset and rejects invalid or reversed ranges', async () => {
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: fixture.businessA,
      userId: fixture.ownerA.id,
    });

    const exact = await request(app)
      .get('/api/v1/dashboard/summary')
      .query({ from: '2026-01-10T21:30:00Z', to: '2026-01-10T21:30:00Z' })
      .set('Cookie', cookieHeader);
    expect(exact.status).toBe(200);
    expect(exact.body.totalSales).toBe('749.50');
    expect(exact.body.completedOrders).toBe(1);

    for (const query of [
      { from: 'not-a-date' },
      { from: '2026-02-30' },
      { from: '2026-02-01', to: '2026-01-01' },
      { from: '2026-01-11T23:59:59Z', to: '2026-01-11' },
      { from: '2026-02-01T00:00:00Z', to: '2026-01-01T00:00:00Z' },
    ]) {
      expectError(
        await request(app)
          .get('/api/v1/dashboard/summary')
          .query(query)
          .set('Cookie', cookieHeader),
        400,
        'VALIDATION_FAILED'
      );
    }
  });

  it('isolates business A totals from business B and returns zeros for an empty business', async () => {
    const [ownerA, ownerB, emptyOwner] = await Promise.all([
      loginAs('BUSINESS_ADMIN', { businessId: fixture.businessA, userId: fixture.ownerA.id }),
      loginAs('BUSINESS_ADMIN', { businessId: fixture.businessB, userId: fixture.ownerB.id }),
      loginAs('BUSINESS_ADMIN', {
        businessId: fixture.emptyBusiness,
        userId: fixture.emptyOwner.id,
      }),
    ]);

    const [resA, resB, resEmpty, directAggB] = await Promise.all([
      request(app).get('/api/v1/dashboard/summary').set('Cookie', ownerA.cookieHeader),
      request(app).get('/api/v1/dashboard/summary').set('Cookie', ownerB.cookieHeader),
      request(app).get('/api/v1/dashboard/summary').set('Cookie', emptyOwner.cookieHeader),
      prisma.salesOrder.aggregate({
        where: { businessId: fixture.businessB, status: { in: [...REVENUE_STATUSES] } },
        _sum: { total: true },
      }),
    ]);

    expect(resB.body.totalSales).toBe(directAggB._sum.total?.toFixed(2));
    expect(resA.body.totalSales).not.toBe(resB.body.totalSales);
    expect(resA.body.stockUnits).not.toBe(resB.body.stockUnits);

    expect(resEmpty.status).toBe(200);
    expect(resEmpty.body).toMatchObject({
      totalSales: '0.00',
      completedOrders: 0,
      pendingOrders: 0,
      totalProducts: 0,
      stockUnits: 0,
      stockValue: '0.00',
      lowStockCount: 0,
      attentionItems: [],
      recentOrders: [],
      throughput: [],
      byBranch: [],
    });
  });

  it('does not modify database rows', async () => {
    const before = await Promise.all([
      prisma.salesOrder.count({ where: { businessId: fixture.businessA } }),
      prisma.stockLevel.count({ where: { businessId: fixture.businessA } }),
      prisma.product.count({ where: { businessId: fixture.businessA } }),
    ]);
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: fixture.businessA,
      userId: fixture.ownerA.id,
    });
    await request(app).get('/api/v1/dashboard/summary').set('Cookie', cookieHeader);
    const after = await Promise.all([
      prisma.salesOrder.count({ where: { businessId: fixture.businessA } }),
      prisma.stockLevel.count({ where: { businessId: fixture.businessA } }),
      prisma.product.count({ where: { businessId: fixture.businessA } }),
    ]);
    expect(after).toEqual(before);
  });

  it('returns OwnerDashboardData shape with stats, categories, byBranch salesToday/salesPeriod, and no mock-only fields', async () => {
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: fixture.businessA,
      userId: fixture.ownerA.id,
    });
    const res = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('policyStatus');
    expect(res.body).not.toHaveProperty('avgVerificationTime');
    expect(res.body).not.toHaveProperty('stockGrowth');
    expect(typeof res.body.businessName).toBe('string');
    expect(res.body.stats).toHaveLength(4);
    expect(Array.isArray(res.body.categories)).toBe(true);
    expect(res.body.byBranch.length).toBeGreaterThanOrEqual(2);
    for (const branch of res.body.byBranch as Array<{
      branchId: string;
      branchName: string;
      salesToday: string;
      salesPeriod: string;
      unitsInStock: number;
      lowStockCount: number;
    }>) {
      expect(typeof branch.branchId).toBe('string');
      expect(typeof branch.branchName).toBe('string');
      expect(branch.salesToday).toMatch(/^\d+\.\d{2}$/);
      expect(branch.salesPeriod).toMatch(/^\d+\.\d{2}$/);
      expect(typeof branch.unitsInStock).toBe('number');
      expect(typeof branch.lowStockCount).toBe('number');
    }
  });

  it('counts byBranch sales and locationId filter once per order when StockMovement reason has "Order " prefix and multiple items', async () => {
    const biz = await prisma.business.create({
      data: { name: 'Dash Branch Match Biz', status: 'ACTIVE' },
    });
    const loc1 = await prisma.location.create({
      data: { businessId: biz.id, name: 'Branch One', type: 'SHOWROOM' },
    });
    const loc2 = await prisma.location.create({
      data: { businessId: biz.id, name: 'Branch Two', type: 'DEPOT' },
    });
    const owner = await prisma.user.create({
      data: {
        businessId: biz.id,
        email: `dash-branch-${Date.now()}@test.et`,
        passwordHash: 'hash',
        name: 'Owner',
        role: 'BUSINESS_ADMIN',
      },
    });
    const prod1 = await prisma.product.create({
      data: {
        businessId: biz.id,
        sku: `DB-1-${Date.now()}`,
        name: 'Item 1',
        unit: 'pcs',
        price: '100.00',
        costPrice: '50.00',
      },
    });
    const prod2 = await prisma.product.create({
      data: {
        businessId: biz.id,
        sku: `DB-2-${Date.now()}`,
        name: 'Item 2',
        unit: 'pcs',
        price: '200.00',
        costPrice: '100.00',
      },
    });

    const now = new Date();
    const orderNumber = 'SO-000101';
    await prisma.salesOrder.create({
      data: {
        businessId: biz.id,
        orderNumber,
        status: 'COMPLETED',
        total: '500.00',
        locationId: loc1.id,
        createdBy: owner.id,
        createdAt: now,
        items: {
          create: [
            {
              businessId: biz.id,
              productId: prod1.id,
              quantity: 1,
              unitPrice: '100.00',
              lineTotal: '100.00',
            },
            {
              businessId: biz.id,
              productId: prod2.id,
              quantity: 2,
              unitPrice: '200.00',
              lineTotal: '400.00',
            },
          ],
        },
      },
    });
    await prisma.stockMovement.createMany({
      data: [
        {
          businessId: biz.id,
          productId: prod1.id,
          locationId: loc1.id,
          type: 'SALE',
          amount: -1,
          reason: `Order ${orderNumber}`,
          userId: owner.id,
          createdAt: now,
        },
        {
          businessId: biz.id,
          productId: prod2.id,
          locationId: loc1.id,
          type: 'SALE',
          amount: -2,
          reason: `Order ${orderNumber}`,
          userId: owner.id,
          createdAt: now,
        },
      ],
    });

    try {
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: biz.id,
        userId: owner.id,
      });

      const allRes = await request(app)
        .get('/api/v1/dashboard/summary')
        .set('Cookie', cookieHeader);
      expect(allRes.status).toBe(200);
      expect(allRes.body.totalSales).toBe('500.00');
      expect(allRes.body.completedOrders).toBe(1);

      const branch1 = (allRes.body.byBranch as Array<{
        branchId: string;
        salesToday: string;
        salesPeriod: string;
      }>).find((b) => b.branchId === loc1.id);
      const branch2 = (allRes.body.byBranch as Array<{
        branchId: string;
        salesToday: string;
        salesPeriod: string;
      }>).find((b) => b.branchId === loc2.id);

      expect(branch1?.salesToday).toBe('500.00');
      expect(branch1?.salesPeriod).toBe('500.00');
      expect(branch2?.salesToday).toBe('0.00');
      expect(branch2?.salesPeriod).toBe('0.00');

      const loc1Res = await request(app)
        .get('/api/v1/dashboard/summary')
        .query({ locationId: loc1.id })
        .set('Cookie', cookieHeader);
      expect(loc1Res.status).toBe(200);
      expect(loc1Res.body.totalSales).toBe('500.00');
      expect(loc1Res.body.completedOrders).toBe(1);

      const loc2Res = await request(app)
        .get('/api/v1/dashboard/summary')
        .query({ locationId: loc2.id })
        .set('Cookie', cookieHeader);
      expect(loc2Res.status).toBe(200);
      expect(loc2Res.body.totalSales).toBe('0.00');
      expect(loc2Res.body.completedOrders).toBe(0);
    } finally {
      await prisma.salesOrderItem.deleteMany({ where: { businessId: biz.id } });
      await prisma.salesOrder.deleteMany({ where: { businessId: biz.id } });
      await deleteHistory((tx) => tx.stockMovement.deleteMany({ where: { businessId: biz.id } }));
      await prisma.product.deleteMany({ where: { businessId: biz.id } });
      await prisma.location.deleteMany({ where: { businessId: biz.id } });
      await prisma.user.deleteMany({ where: { businessId: biz.id } });
      await prisma.business.delete({ where: { id: biz.id } });
    }
  });
});
