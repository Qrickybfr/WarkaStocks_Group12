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
import type { SalesReportResponse, StockReportResponse } from './contract';
import { ACTIVE_PRODUCTS_ONLY, REVENUE_STATUSES } from './schema';
import { seedM8Fixture, type M8Fixture } from './testing/m8-fixture';
import { createM8TestApp, loginAs } from './testing/test-app';

const app = createM8TestApp();
let fixture: M8Fixture;

function expectError(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body.error?.code).toBe(code);
  expect(res.body.error?.message).toEqual(expect.any(String));
  expect(res.body.error).toHaveProperty('details');
}

describe('M8 JSON reports', () => {
  beforeAll(async () => {
    fixture = await seedM8Fixture();
  });

  afterAll(async () => {
    await fixture.cleanup();
  });

  describe('GET /api/v1/reports/sales', () => {
    it('returns DB-paginated sales rows with status, customerName, itemCount, and summary', async () => {
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      const res = await request(app)
        .get('/api/v1/reports/sales')
        .query({ page: 1, pageSize: 2 })
        .set('Cookie', cookieHeader);

      const agg = await prisma.salesOrder.aggregate({
        where: { businessId: fixture.businessA, status: { in: [...REVENUE_STATUSES] } },
        _sum: { total: true },
        _count: { _all: true },
      });

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      const typedSales = res.body as SalesReportResponse;
      expect(typedSales satisfies SalesReportResponse).toBeDefined();
      expect(res.body.page).toBe(1);
      expect(res.body.pageSize).toBe(2);
      expect(res.body.total).toBe(agg._count._all);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.summary).toEqual({
        totalSales: agg._sum.total?.toFixed(2) ?? '0.00',
        orderCount: agg._count._all,
      });

      for (const item of res.body.items as Array<{
        status: string;
        customerName: string | null;
        itemCount: number;
        total: string;
        createdAt: string;
      }>) {
        expect(item.status).toBe('COMPLETED');
        expect(typeof item.itemCount).toBe('number');
        expect(item.total).toMatch(/^\d+\.\d{2}$/);
        expect(item.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);
      }

      // A-COMP-2 is walk-in (customerName === null)
      const walkIn = (
        res.body.items as Array<{ orderNumber: string; customerName: string | null }>
      ).find((item) => item.orderNumber === 'A-COMP-2');
      expect(walkIn?.customerName).toBeNull();
    });

    it('enforces auth, role separation, and inactive business rules', async () => {
      expectError(await request(app).get('/api/v1/reports/sales'), 401, 'UNAUTHENTICATED');

      for (const [role, user] of [
        ['SALES_REP', fixture.salesA],
        ['STOREKEEPER', fixture.storeA],
        ['SUPER_ADMIN', fixture.superAdmin],
      ] as const) {
        const { cookieHeader } = await loginAs(role, {
          businessId: user.businessId,
          userId: user.id,
        });
        expectError(
          await request(app).get('/api/v1/reports/sales').set('Cookie', cookieHeader),
          403,
          'FORBIDDEN'
        );
      }

      const inactive = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.inactiveBusiness,
        userId: fixture.inactiveOwner.id,
      });
      expectError(
        await request(app).get('/api/v1/reports/sales').set('Cookie', inactive.cookieHeader),
        403,
        'BUSINESS_NOT_ACTIVE'
      );
    });

    it('defaults to REVENUE_STATUSES and honours an explicit valid status param', async () => {
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });

      const defaultRes = await request(app)
        .get('/api/v1/reports/sales')
        .set('Cookie', cookieHeader);
      expect(
        (defaultRes.body.items as Array<{ orderNumber: string }>)
          .map((item) => item.orderNumber)
          .sort()
      ).toEqual(['A-COMP-1', 'A-COMP-2', 'A-COMP-LAST']);

      const confRes = await request(app)
        .get('/api/v1/reports/sales')
        .query({ status: 'CONFIRMED' })
        .set('Cookie', cookieHeader);
      expect(confRes.status).toBe(200);
      expect(confRes.body.total).toBe(1);
      expect(confRes.body.items[0].orderNumber).toBe('A-CONF');
      expect(confRes.body.summary).toEqual({ totalSales: '999.00', orderCount: 1 });
    });

    it('handles Addis Ababa date-only boundaries including 21:30 UTC and last-ms order', async () => {
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      const res = await request(app)
        .get('/api/v1/reports/sales')
        .query({ from: '2026-01-11', to: '2026-01-11' })
        .set('Cookie', cookieHeader);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(2);
      expect(
        (res.body.items as Array<{ orderNumber: string }>)
          .map((item) => item.orderNumber)
          .sort()
      ).toEqual(['A-COMP-2', 'A-COMP-LAST']);
      expect(res.body.summary).toEqual({ totalSales: '849.75', orderCount: 2 });
    });

    it('paginates cleanly across all pages without duplicate or skipped rows', async () => {
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      const p1 = await request(app)
        .get('/api/v1/reports/sales')
        .query({ page: 1, pageSize: 1 })
        .set('Cookie', cookieHeader);
      const p2 = await request(app)
        .get('/api/v1/reports/sales')
        .query({ page: 2, pageSize: 1 })
        .set('Cookie', cookieHeader);
      const p3 = await request(app)
        .get('/api/v1/reports/sales')
        .query({ page: 3, pageSize: 1 })
        .set('Cookie', cookieHeader);

      const ids = [...p1.body.items, ...p2.body.items, ...p3.body.items].map(
        (item: { id: string }) => item.id
      );
      expect(p1.body.total).toBe(3);
      expect(new Set(ids).size).toBe(3);
    });

    it('validates bad dates, reversed ranges, unknown status enum, and pagination', async () => {
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      for (const query of [
        { from: 'bad-date' },
        { from: '2026-02-30' },
        { from: '2026-02-01', to: '2026-01-01' },
        { from: '2026-02-01T00:00:00Z', to: '2026-01-01T00:00:00Z' },
        { status: 'UNKNOWN_ENUM' },
        { page: 0 },
        { pageSize: 0 },
        { pageSize: 101 },
      ]) {
        expectError(
          await request(app)
            .get('/api/v1/reports/sales')
            .query(query)
            .set('Cookie', cookieHeader),
          400,
          'VALIDATION_FAILED'
        );
      }
    });

    it('never leaks business B orders or totals', async () => {
      const [ownerA, ownerB] = await Promise.all([
        loginAs('BUSINESS_ADMIN', { businessId: fixture.businessA, userId: fixture.ownerA.id }),
        loginAs('BUSINESS_ADMIN', { businessId: fixture.businessB, userId: fixture.ownerB.id }),
      ]);
      const [resA, resB] = await Promise.all([
        request(app)
          .get('/api/v1/reports/sales')
          .query({ productId: fixture.productB, locationId: fixture.depotB })
          .set('Cookie', ownerA.cookieHeader),
        request(app).get('/api/v1/reports/sales').set('Cookie', ownerB.cookieHeader),
      ]);

      expect(resA.status).toBe(200);
      expect(
        (resA.body.items as Array<{ orderNumber: string }>).every((item) =>
          item.orderNumber.startsWith('A-')
        )
      ).toBe(true);
      expect(
        (resB.body.items as Array<{ orderNumber: string }>).every((item) =>
          item.orderNumber.startsWith('B-')
        )
      ).toBe(true);
      expect(resA.body.summary.totalSales).not.toBe(resB.body.summary.totalSales);
    });
  });

  describe('GET /api/v1/reports/stock', () => {
    it('flags lowStock by product total across locations while keeping per-location quantity', async () => {
      const { cookieHeader } = await loginAs('STOREKEEPER', {
        businessId: fixture.businessA,
        userId: fixture.storeA.id,
      });
      const res = await request(app)
        .get('/api/v1/reports/stock')
        .query({ page: 1, pageSize: 100 })
        .set('Cookie', cookieHeader);

      const expectedCount = await prisma.stockLevel.count({
        where: {
          businessId: fixture.businessA,
          ...(ACTIVE_PRODUCTS_ONLY ? { product: { active: true } } : {}),
        },
      });
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      const typedStock = res.body as StockReportResponse;
      expect(typedStock satisfies StockReportResponse).toBeDefined();
      expect(res.body.total).toBe(expectedCount);

      const items = res.body.items as Array<{
        sku: string;
        name: string;
        productId: string;
        locationName: string;
        locationId: string;
        quantity: number;
        lowStock: boolean;
      }>;

      // Active-product rule excludes A-INACTIVE (active: false, qty 50)
      expect(items.every((item) => item.sku !== 'A-INACTIVE')).toBe(true);

      // Stable readable ordering matches DB orderBy (product.name, productId, location.name, locationId)
      const directOrdered = (await prisma.stockLevel.findMany({
        where: {
          businessId: fixture.businessA,
          ...(ACTIVE_PRODUCTS_ONLY ? { product: { active: true } } : {}),
        },
        select: { productId: true, locationId: true },
        orderBy: [
          { product: { name: 'asc' } },
          { productId: 'asc' },
          { location: { name: 'asc' } },
          { locationId: 'asc' },
        ],
      })) as Array<{ productId: string; locationId: string }>;
      expect(items.map((r) => `${r.productId}:${r.locationId}`)).toEqual(
        directOrdered.map((r) => `${r.productId}:${r.locationId}`)
      );

      // A-MULTI-OK has 100 at depot + 3 at showroom = 103 > reorderPoint 5 -> BOTH rows false
      const multiOkShowroom = items.find(
        (item) => item.sku === 'A-MULTI-OK' && item.locationName === 'A Showroom'
      );
      expect(multiOkShowroom?.quantity).toBe(3);
      expect(multiOkShowroom?.lowStock).toBe(false);

      // A-MULTI-LOW has 2 + 2 = 4 <= reorderPoint 5 -> BOTH rows true
      const multiLowRows = items.filter((item) => item.sku === 'A-MULTI-LOW');
      expect(multiLowRows).toHaveLength(2);
      expect(multiLowRows.every((row) => row.lowStock === true)).toBe(true);

      // A-BOUNDARY has 5 <= 5 -> true
      expect(items.find((item) => item.sku === 'A-BOUNDARY')?.lowStock).toBe(true);
      // Business B rows never appear
      expect(items.every((item) => !item.sku.startsWith('B-'))).toBe(true);
    });

    it('enforces auth, roles, pagination, validation, and empty business', async () => {
      expectError(await request(app).get('/api/v1/reports/stock'), 401, 'UNAUTHENTICATED');

      for (const [role, user] of [
        ['SALES_REP', fixture.salesA],
        ['SUPER_ADMIN', fixture.superAdmin],
      ] as const) {
        const { cookieHeader } = await loginAs(role, {
          businessId: user.businessId,
          userId: user.id,
        });
        expectError(
          await request(app).get('/api/v1/reports/stock').set('Cookie', cookieHeader),
          403,
          'FORBIDDEN'
        );
      }

      const ownerA = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      const p1 = await request(app)
        .get('/api/v1/reports/stock')
        .query({ page: 1, pageSize: 2 })
        .set('Cookie', ownerA.cookieHeader);
      const p2 = await request(app)
        .get('/api/v1/reports/stock')
        .query({ page: 2, pageSize: 2 })
        .set('Cookie', ownerA.cookieHeader);
      const keys = [...p1.body.items, ...p2.body.items].map(
        (item: { productId: string; locationId: string }) =>
          `${item.productId}:${item.locationId}`
      );
      expect(new Set(keys).size).toBe(4);

      expectError(
        await request(app)
          .get('/api/v1/reports/stock')
          .query({ pageSize: 101 })
          .set('Cookie', ownerA.cookieHeader),
        400,
        'VALIDATION_FAILED'
      );

      expectError(
        await request(app)
          .get('/api/v1/reports/stock')
          .query({ from: '2026-02-01', to: '2026-01-01' })
          .set('Cookie', ownerA.cookieHeader),
        400,
        'VALIDATION_FAILED'
      );

      const empty = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.emptyBusiness,
        userId: fixture.emptyOwner.id,
      });
      const emptyRes = await request(app)
        .get('/api/v1/reports/stock')
        .set('Cookie', empty.cookieHeader);
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body).toEqual({ items: [], page: 1, pageSize: 100, total: 0 });
    });

    it('leaves database counts unchanged', async () => {
      const before = await Promise.all([
        prisma.salesOrder.count({ where: { businessId: fixture.businessA } }),
        prisma.stockLevel.count({ where: { businessId: fixture.businessA } }),
      ]);
      const ownerA = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      await request(app).get('/api/v1/reports/sales').set('Cookie', ownerA.cookieHeader);
      await request(app).get('/api/v1/reports/stock').set('Cookie', ownerA.cookieHeader);
      const after = await Promise.all([
        prisma.salesOrder.count({ where: { businessId: fixture.businessA } }),
        prisma.stockLevel.count({ where: { businessId: fixture.businessA } }),
      ]);
      expect(after).toEqual(before);
    });
  });
});
