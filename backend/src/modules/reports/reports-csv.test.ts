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
import { UTF8_BOM } from './csv';
import { seedM8Fixture, type M8Fixture } from './testing/m8-fixture';
import { parseCsv } from './testing/parse-csv';
import { createM8TestApp, loginAs } from './testing/test-app';

const app = createM8TestApp();
let fixture: M8Fixture;

function expectError(res: request.Response, status: number, code: string) {
  expect(res.status).toBe(status);
  expect(res.body.error?.code).toBe(code);
  expect(res.body.error?.message).toEqual(expect.any(String));
  expect(res.body.error).toHaveProperty('details');
}

describe('M8 CSV exports', () => {
  beforeAll(async () => {
    fixture = await seedM8Fixture();
  });

  afterAll(async () => {
    await fixture.cleanup();
  });

  describe('GET /api/v1/reports/sales.csv', () => {
    it('returns BOM-prefixed CSV with dated filename, matching headers, and filtered JSON rows', async () => {
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      const range = { from: '2026-01-11', to: '2026-01-11' };
      const [csvRes, jsonRes] = await Promise.all([
        request(app).get('/api/v1/reports/sales.csv').query(range).set('Cookie', cookieHeader),
        request(app).get('/api/v1/reports/sales').query(range).set('Cookie', cookieHeader),
      ]);

      expect(csvRes.status).toBe(200);
      expect(csvRes.headers['cache-control']).toBe('no-store');
      expect(csvRes.headers['content-type']).toMatch(/^text\/csv; charset=utf-8/i);
      expect(csvRes.headers['content-disposition']).toMatch(
        /^attachment; filename="sales-\d{4}-\d{2}-\d{2}\.csv"$/
      );
      expect(csvRes.text.startsWith(UTF8_BOM)).toBe(true);

      const rows = parseCsv(csvRes.text);
      expect(rows[0]).toEqual([
        'id',
        'orderNumber',
        'status',
        'customerName',
        'itemCount',
        'total',
        'createdAt',
        'customerPhone',
        'branchName',
        'soldBy',
      ]);
      expect(rows.length - 1).toBe(jsonRes.body.summary.orderCount);
      for (let i = 0; i < jsonRes.body.orders.length; i++) {
        const item = jsonRes.body.orders[i];
        expect(rows[i + 1]).toEqual([
          expect.any(String),
          item.orderNo,
          'COMPLETED',
          item.customerName === 'Walk-in customer' ? '' : item.customerName,
          expect.any(String),
          item.total,
          expect.any(String),
          // Leading + is escaped so spreadsheets do not read it as a formula.
          item.customerPhone?.replace(/^\+/, "'+") ?? '',
          item.branchName ?? '',
          item.soldBy,
        ]);
      }
    });

    it('enforces auth, role rules, inactive business, and cross-business isolation', async () => {
      expectError(await request(app).get('/api/v1/reports/sales.csv'), 401, 'UNAUTHENTICATED');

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
          await request(app).get('/api/v1/reports/sales.csv').set('Cookie', cookieHeader),
          403,
          'FORBIDDEN'
        );
      }

      const inactive = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.inactiveBusiness,
        userId: fixture.inactiveOwner.id,
      });
      expectError(
        await request(app).get('/api/v1/reports/sales.csv').set('Cookie', inactive.cookieHeader),
        403,
        'BUSINESS_NOT_ACTIVE'
      );

      const ownerA = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      const resA = await request(app)
        .get('/api/v1/reports/sales.csv')
        .set('Cookie', ownerA.cookieHeader);
      expect(resA.text).not.toContain('B-COMP');
      expect(resA.text).not.toContain('20000.00');
    });

    it('returns JSON 500 error (not broken CSV) when first sales query fails', async () => {
      const ownerA = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      const spy = vi
        .spyOn(prisma.salesOrder, 'findMany')
        .mockRejectedValueOnce(new Error('Simulated DB failure'));
      try {
        const res = await request(app)
          .get('/api/v1/reports/sales.csv')
          .set('Cookie', ownerA.cookieHeader);
        expectError(res, 500, 'INTERNAL_SERVER_ERROR');
        expect(res.headers['content-type']).toMatch(/application\/json/);
      } finally {
        spy.mockRestore();
      }
    });

    it('streams 2,100+ rows in batches without truncation', async () => {
      const bulkBiz = await prisma.business.create({
        data: { name: `${fixture.runPrefix}-bulk-sales`, status: 'ACTIVE' },
      });
      const bulkOwner = await prisma.user.create({
        data: {
          businessId: bulkBiz.id,
          role: 'BUSINESS_ADMIN',
          email: `${fixture.runPrefix}-bulk-sales@test.local`,
          name: 'Bulk Sales Owner',
          passwordHash: 'test-password-hash',
        },
      });
      try {
        await prisma.salesOrder.createMany({
          data: Array.from({ length: 2100 }, (_, index) => ({
            businessId: bulkBiz.id,
            orderNumber: `BULK-ORD-${String(index).padStart(4, '0')}`,
            total: '10.00',
            status: 'COMPLETED',
            createdBy: bulkOwner.id,
            createdAt: new Date('2026-01-15T12:00:00.000Z'),
          })),
        });

        const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
          businessId: bulkBiz.id,
          userId: bulkOwner.id,
        });
        const res = await request(app)
          .get('/api/v1/reports/sales.csv')
          .set('Cookie', cookieHeader);
        expect(res.status).toBe(200);
        expect(res.text.startsWith(UTF8_BOM)).toBe(true);
        const rows = parseCsv(res.text);
        expect(rows.length - 1).toBe(2100);
      } finally {
        await prisma.salesOrder.deleteMany({ where: { businessId: bulkBiz.id } });
        await prisma.user.deleteMany({ where: { businessId: bulkBiz.id } });
        await prisma.business.deleteMany({ where: { id: bulkBiz.id } });
      }
    });
  });

  describe('GET /api/v1/reports/stock.csv', () => {
    it('returns BOM-prefixed CSV with dated filename, Amharic text, escaping, and formula neutralisation', async () => {
      const store = await loginAs('STOREKEEPER', {
        businessId: fixture.businessA,
        userId: fixture.storeA.id,
      });
      const [csvRes, jsonRes] = await Promise.all([
        request(app).get('/api/v1/reports/stock.csv').set('Cookie', store.cookieHeader),
        request(app)
          .get('/api/v1/reports/stock')
          .query({ page: 1, pageSize: 100 })
          .set('Cookie', store.cookieHeader),
      ]);

      expect(csvRes.status).toBe(200);
      expect(csvRes.headers['cache-control']).toBe('no-store');
      expect(csvRes.headers['content-type']).toMatch(/^text\/csv; charset=utf-8/i);
      expect(csvRes.headers['content-disposition']).toMatch(
        /^attachment; filename="stock-\d{4}-\d{2}-\d{2}\.csv"$/
      );
      expect(csvRes.text.startsWith(UTF8_BOM)).toBe(true);

      const rows = parseCsv(csvRes.text);
      expect(rows[0]).toEqual([
        'productId',
        'sku',
        'name',
        'locationId',
        'locationName',
        'quantity',
        'reorderPoint',
        'lowStock',
      ]);
      expect(rows.length - 1).toBe(jsonRes.body.rows.length);
      // CSV row order matches JSON stock report order identically
      expect(rows.slice(1).map((r) => `${r[0]}:${r[4]}`)).toEqual(
        (jsonRes.body.rows as Array<{ productId: string; locationName: string }>).map(
          (item) => `${item.productId}:${item.locationName}`
        )
      );
      // Inactive product with stock is excluded
      expect(csvRes.text).not.toContain('A-INACTIVE');

      const boundaryRow = rows.find((row) => row[1] === 'A-BOUNDARY');
      expect(boundaryRow?.[2]).toBe('Boundary, "Coffee"\nቡና');

      const formulaRow = rows.find((row) => row[1] === 'A-FORMULA');
      expect(formulaRow?.[2]).toBe("'=Injection Product");

      expect(csvRes.text).not.toContain('B-ONE');
      expect(csvRes.text).not.toContain(fixture.depotB);
    });

    it('enforces auth and role rules on stock.csv', async () => {
      expectError(await request(app).get('/api/v1/reports/stock.csv'), 401, 'UNAUTHENTICATED');

      for (const [role, user] of [
        ['SALES_REP', fixture.salesA],
        ['SUPER_ADMIN', fixture.superAdmin],
      ] as const) {
        const { cookieHeader } = await loginAs(role, {
          businessId: user.businessId,
          userId: user.id,
        });
        expectError(
          await request(app).get('/api/v1/reports/stock.csv').set('Cookie', cookieHeader),
          403,
          'FORBIDDEN'
        );
      }
    });

    it('returns JSON 500 error (not broken CSV) when first stock query fails', async () => {
      const store = await loginAs('STOREKEEPER', {
        businessId: fixture.businessA,
        userId: fixture.storeA.id,
      });
      const spy = vi
        .spyOn(prisma.stockLevel, 'findMany')
        .mockRejectedValueOnce(new Error('Simulated DB failure'));
      try {
        const res = await request(app)
          .get('/api/v1/reports/stock.csv')
          .set('Cookie', store.cookieHeader);
        expectError(res, 500, 'INTERNAL_SERVER_ERROR');
        expect(res.headers['content-type']).toMatch(/application\/json/);
      } finally {
        spy.mockRestore();
      }
    });

    it('streams 2,100+ stock rows in batches without truncation', async () => {
      const bulkBiz = await prisma.business.create({
        data: { name: `${fixture.runPrefix}-bulk-stock`, status: 'ACTIVE' },
      });
      const bulkOwner = await prisma.user.create({
        data: {
          businessId: bulkBiz.id,
          role: 'BUSINESS_ADMIN',
          email: `${fixture.runPrefix}-bulk-stock@test.local`,
          name: 'Bulk Stock Owner',
          passwordHash: 'test-password-hash',
        },
      });
      try {
        const loc = await prisma.location.create({
          data: { businessId: bulkBiz.id, name: 'Bulk Depot', type: 'DEPOT' },
        });
        const cat = await prisma.category.create({
          data: { businessId: bulkBiz.id, name: 'Bulk Cat' },
        });
        await prisma.product.createMany({
          data: Array.from({ length: 2100 }, (_, index) => ({
            businessId: bulkBiz.id,
            sku: `BULK-${String(index).padStart(4, '0')}`,
            name: `Bulk Product ${index}`,
            categoryId: cat.id,
            unit: 'pcs',
            price: '10.00',
            costPrice: '5.00',
            reorderPoint: 2,
          })),
        });
        const products = (await prisma.product.findMany({
          where: { businessId: bulkBiz.id },
          select: { id: true },
        })) as Array<{ id: string }>;
        await prisma.stockLevel.createMany({
          data: products.map((product) => ({
            businessId: bulkBiz.id,
            productId: product.id,
            locationId: loc.id,
            quantity: 3,
          })),
        });

        const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
          businessId: bulkBiz.id,
          userId: bulkOwner.id,
        });
        const res = await request(app)
          .get('/api/v1/reports/stock.csv')
          .set('Cookie', cookieHeader);
        expect(res.status).toBe(200);
        const rows = parseCsv(res.text);
        expect(rows.length - 1).toBe(2100);
      } finally {
        await prisma.stockLevel.deleteMany({ where: { businessId: bulkBiz.id } });
        await prisma.product.deleteMany({ where: { businessId: bulkBiz.id } });
        await prisma.category.deleteMany({ where: { businessId: bulkBiz.id } });
        await prisma.location.deleteMany({ where: { businessId: bulkBiz.id } });
        await prisma.user.deleteMany({ where: { businessId: bulkBiz.id } });
        await prisma.business.deleteMany({ where: { id: bulkBiz.id } });
      }
    }, 15_000);
  });
});
