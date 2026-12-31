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
import type {
  BusinessReportResponse,
  SalesReportResponse,
  StockReportResponse,
} from './contract';
import { REVENUE_STATUSES } from './schema';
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
    it('returns SalesReportData shape with summary, daily, topProducts, and orders', async () => {
      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: fixture.businessA,
        userId: fixture.ownerA.id,
      });
      const res = await request(app)
        .get('/api/v1/reports/sales')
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

      expect(res.body.summary.totalSales).toBe(agg._sum.total?.toFixed(2) ?? '0.00');
      expect(res.body.summary.orderCount).toBe(agg._count._all);
      expect(res.body.summary.averageOrder).toMatch(/^\d+\.\d{2}$/);
      expect(typeof res.body.summary.unitsSold).toBe('number');
      expect(res.body.summary.unitsSold).toBeGreaterThan(0);

      expect(Array.isArray(res.body.daily)).toBe(true);
      expect(res.body.daily.length).toBeGreaterThan(0);
      expect(Array.isArray(res.body.topProducts)).toBe(true);
      expect(res.body.topProducts.length).toBeGreaterThan(0);
      expect(res.body.orders).toHaveLength(agg._count._all);

      const walkIn = (
        res.body.orders as Array<{ orderNo: string; customerName: string }>
      ).find((item) => item.orderNo === 'A-COMP-2');
      expect(walkIn?.customerName).toBe('Walk-in customer');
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
        (defaultRes.body.orders as Array<{ orderNo: string }>)
          .map((item) => item.orderNo)
          .sort()
      ).toEqual(['A-COMP-1', 'A-COMP-2', 'A-COMP-LAST']);

      const confRes = await request(app)
        .get('/api/v1/reports/sales')
        .query({ status: 'CONFIRMED' })
        .set('Cookie', cookieHeader);
      expect(confRes.status).toBe(200);
      expect(confRes.body.summary.orderCount).toBe(1);
      expect(confRes.body.summary.totalSales).toBe('999.00');
      expect(confRes.body.orders[0].orderNo).toBe('A-CONF');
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
      expect(res.body.summary.orderCount).toBe(2);
      expect(res.body.summary.totalSales).toBe('849.75');
      expect(
        (res.body.orders as Array<{ orderNo: string }>)
          .map((item) => item.orderNo)
          .sort()
      ).toEqual(['A-COMP-2', 'A-COMP-LAST']);
    });

    it('validates bad dates, reversed ranges, unknown status enum, and unknown locationId', async () => {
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

      expectError(
        await request(app)
          .get('/api/v1/reports/sales')
          .query({ locationId: fixture.depotB })
          .set('Cookie', cookieHeader),
        404,
        'NOT_FOUND'
      );
    });

    it('never leaks business B orders or totals', async () => {
      const [ownerA, ownerB] = await Promise.all([
        loginAs('BUSINESS_ADMIN', { businessId: fixture.businessA, userId: fixture.ownerA.id }),
        loginAs('BUSINESS_ADMIN', { businessId: fixture.businessB, userId: fixture.ownerB.id }),
      ]);
      const [resA, resB] = await Promise.all([
        request(app).get('/api/v1/reports/sales').set('Cookie', ownerA.cookieHeader),
        request(app).get('/api/v1/reports/sales').set('Cookie', ownerB.cookieHeader),
      ]);

      expect(resA.status).toBe(200);
      expect(
        (resA.body.orders as Array<{ orderNo: string }>).every((item) =>
          item.orderNo.startsWith('A-')
        )
      ).toBe(true);
      expect(
        (resB.body.orders as Array<{ orderNo: string }>).every((item) =>
          item.orderNo.startsWith('B-')
        )
      ).toBe(true);
      expect(resA.body.summary.totalSales).not.toBe(resB.body.summary.totalSales);
    });
  });

  describe('GET /api/v1/reports/stock', () => {
    it('returns StockReportData with summary, byLocation, and rows', async () => {
      const { cookieHeader } = await loginAs('STOREKEEPER', {
        businessId: fixture.businessA,
        userId: fixture.storeA.id,
      });
      const res = await request(app)
        .get('/api/v1/reports/stock')
        .set('Cookie', cookieHeader);

      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      const typedStock = res.body as StockReportResponse;
      expect(typedStock satisfies StockReportResponse).toBeDefined();

      expect(res.body.summary).toEqual({
        productCount: 5,
        totalUnits: 114,
        lowStockCount: 3,
        outOfStockCount: 1,
        stockValueAtCost: expect.stringMatching(/^\d+\.\d{2}$/),
      });
      expect(res.body.byLocation).toHaveLength(2);
      expect(
        (res.body.rows as Array<{ sku: string }>).every((item) => item.sku !== 'A-INACTIVE')
      ).toBe(true);
      expect(
        (res.body.rows as Array<{ sku: string }>).every((item) => !item.sku.startsWith('B-'))
      ).toBe(true);

      // Filter by locationId returns only that location
      const depotRes = await request(app)
        .get('/api/v1/reports/stock')
        .query({ locationId: fixture.depotA })
        .set('Cookie', cookieHeader);
      expect(depotRes.status).toBe(200);
      expect(depotRes.body.byLocation).toHaveLength(1);
      expect(depotRes.body.byLocation[0].locationId).toBe(fixture.depotA);
    });

    it('enforces auth, roles, validation, and empty business', async () => {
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
      expect(emptyRes.body).toEqual({
        summary: {
          productCount: 0,
          totalUnits: 0,
          lowStockCount: 0,
          outOfStockCount: 0,
          stockValueAtCost: '0.00',
        },
        byLocation: [],
        rows: [],
      });
    });
  });

  describe('GET /api/v1/reports/business', () => {
    it('returns overview series and branch table counting ISSUED+ POs by issuedAt and excluding DRAFT/CANCELLED', async () => {
      const biz = await prisma.business.create({
        data: { name: 'Overview Single Branch', status: 'ACTIVE' },
      });
      const loc = await prisma.location.create({
        data: { businessId: biz.id, name: 'Main Branch', type: 'SHOWROOM' },
      });
      const owner = await prisma.user.create({
        data: {
          businessId: biz.id,
          email: `overview-owner-${Date.now()}@test.et`,
          passwordHash: 'hash',
          name: 'Overview Owner',
          role: 'BUSINESS_ADMIN',
          roles: ['BUSINESS_ADMIN'],
        },
      });
      const cat = await prisma.category.create({
        data: { businessId: biz.id, name: 'Phones' },
      });
      const prod = await prisma.product.create({
        data: {
          businessId: biz.id,
          categoryId: cat.id,
          sku: `OVR-SKU-${Date.now()}`,
          name: 'Overview Phone',
          unit: 'pcs',
          price: '500.00',
          costPrice: '300.00',
          reorderPoint: 2,
        },
      });
      await prisma.stockLevel.create({
        data: { businessId: biz.id, productId: prod.id, locationId: loc.id, quantity: 5 },
      });
      const sup = await prisma.supplier.create({
        data: { businessId: biz.id, name: 'Sup 1', phone: '+251911000001' },
      });

      const now = new Date();
      const orderNumber = `SO-OVR-${Date.now()}`;
      // Completed order: 2 * 500 = 1000.00
      await prisma.salesOrder.create({
        data: {
          businessId: biz.id,
          orderNumber,
          status: 'COMPLETED',
          total: '1000.00',
          locationId: loc.id,
          createdBy: owner.id,
          createdAt: now,
        },
      });
      await prisma.stockMovement.create({
        data: {
          businessId: biz.id,
          productId: prod.id,
          locationId: loc.id,
          type: 'SALE',
          amount: -2,
          reason: orderNumber,
          userId: owner.id,
          createdAt: now,
        },
      });

      const receivedPoNumber = `PO-OVR-RCV-${Date.now()}`;
      await prisma.stockMovement.create({
        data: {
          businessId: biz.id,
          productId: prod.id,
          locationId: loc.id,
          type: 'RECEIPT',
          amount: 3,
          reason: `PO ${receivedPoNumber}`,
          userId: owner.id,
          createdAt: now,
        },
      });
      // PO partly received: 4 ordered, 3 booked in (counted: 3 * 250 = 750.00)
      await prisma.purchaseOrder.create({
        data: {
          businessId: biz.id,
          poNumber: receivedPoNumber,
          supplierId: sup.id,
          locationId: loc.id,
          status: 'PARTIALLY_RECEIVED',
          issuedAt: now,
          items: {
            create: {
              businessId: biz.id,
              productId: prod.id,
              quantityOrdered: 4,
              quantityReceived: 3,
              unitCost: '250.00',
            },
          },
        },
      });

      // PO DRAFT (excluded) & CANCELLED (excluded)
      await prisma.purchaseOrder.create({
        data: {
          businessId: biz.id,
          poNumber: `PO-OVR-DRF-${Date.now()}`,
          supplierId: sup.id,
          locationId: loc.id,
          status: 'DRAFT',
          items: {
            create: {
              businessId: biz.id,
              productId: prod.id,
              quantityOrdered: 10,
              unitCost: '250.00',
            },
          },
        },
      });
      await prisma.purchaseOrder.create({
        data: {
          businessId: biz.id,
          poNumber: `PO-OVR-CXL-${Date.now()}`,
          supplierId: sup.id,
          locationId: loc.id,
          status: 'CANCELLED',
          issuedAt: now,
          items: {
            create: {
              businessId: biz.id,
              productId: prod.id,
              quantityOrdered: 10,
              unitCost: '250.00',
            },
          },
        },
      });

      const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
        businessId: biz.id,
        userId: owner.id,
      });

      const res = await request(app)
        .get('/api/v1/reports/business')
        .query({ days: 7 })
        .set('Cookie', cookieHeader);

      expect(res.status).toBe(200);
      const typed = res.body as BusinessReportResponse;
      expect(typed satisfies BusinessReportResponse).toBeDefined();

      expect(res.body.summary).toEqual({
        totalSales: '1000.00',
        orderCount: 1,
        purchasesReceived: '750.00',
        stockValueAtCost: '1500.00',
        unitsInStock: 5,
        lowOrOutCount: 0,
      });
      expect(res.body.daily).toHaveLength(7);
      expect(res.body.rows).toHaveLength(1);
      expect(res.body.rows[0].locationId).toBe(loc.id);
      expect(res.body.rows[0].branchName).toBe('Main Branch');
      expect(res.body.hasActivity).toBe(true);

      // STOREKEEPER and SALES_REP get 403
      const skAuth = await loginAs('STOREKEEPER', {
        businessId: fixture.businessA,
        userId: fixture.storeA.id,
      });
      expectError(
        await request(app).get('/api/v1/reports/business').set('Cookie', skAuth.cookieHeader),
        403,
        'FORBIDDEN'
      );

      await prisma.purchaseOrderItem.deleteMany({ where: { businessId: biz.id } });
      await prisma.purchaseOrder.deleteMany({ where: { businessId: biz.id } });
      await prisma.supplier.deleteMany({ where: { businessId: biz.id } });
      await prisma.salesOrder.deleteMany({ where: { businessId: biz.id } });
      await deleteHistory((tx) => tx.stockMovement.deleteMany({ where: { businessId: biz.id } }));
      await prisma.stockLevel.deleteMany({ where: { businessId: biz.id } });
      await prisma.product.deleteMany({ where: { businessId: biz.id } });
      await prisma.category.deleteMany({ where: { businessId: biz.id } });
      await prisma.location.deleteMany({ where: { businessId: biz.id } });
      await prisma.user.deleteMany({ where: { businessId: biz.id } });
      await prisma.business.delete({ where: { id: biz.id } });
    });

    it('counts a multi-item order once, in its own branch, across branch rows and the locationId filter', async () => {
      const biz = await prisma.business.create({
        data: { name: 'Reports Branch Match Biz', status: 'ACTIVE' },
      });
      const loc1 = await prisma.location.create({
        data: { businessId: biz.id, name: 'Showroom A', type: 'SHOWROOM' },
      });
      const loc2 = await prisma.location.create({
        data: { businessId: biz.id, name: 'Depot B', type: 'DEPOT' },
      });
      const owner = await prisma.user.create({
        data: {
          businessId: biz.id,
          email: `rep-branch-${Date.now()}@test.et`,
          passwordHash: 'hash',
          name: 'Owner',
          role: 'BUSINESS_ADMIN',
        },
      });
      const prod1 = await prisma.product.create({
        data: {
          businessId: biz.id,
          sku: `RB-1-${Date.now()}`,
          name: 'Prod 1',
          unit: 'pcs',
          price: '300.00',
          costPrice: '150.00',
        },
      });
      const prod2 = await prisma.product.create({
        data: {
          businessId: biz.id,
          sku: `RB-2-${Date.now()}`,
          name: 'Prod 2',
          unit: 'pcs',
          price: '200.00',
          costPrice: '100.00',
        },
      });

      const now = new Date();
      const orderNumber = 'SO-000202';
      await prisma.salesOrder.create({
        data: {
          businessId: biz.id,
          orderNumber,
          status: 'COMPLETED',
          total: '800.00',
          locationId: loc1.id,
          createdBy: owner.id,
          createdAt: now,
          items: {
            create: [
              {
                businessId: biz.id,
                productId: prod1.id,
                quantity: 2,
                unitPrice: '300.00',
                lineTotal: '600.00',
              },
              {
                businessId: biz.id,
                productId: prod2.id,
                quantity: 1,
                unitPrice: '200.00',
                lineTotal: '200.00',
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
            amount: -2,
            reason: `Order ${orderNumber}`,
            userId: owner.id,
            createdAt: now,
          },
          {
            businessId: biz.id,
            productId: prod2.id,
            locationId: loc1.id,
            type: 'SALE',
            amount: -1,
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

        const bizRes = await request(app)
          .get('/api/v1/reports/business')
          .query({ days: 30 })
          .set('Cookie', cookieHeader);
        expect(bizRes.status).toBe(200);
        expect(bizRes.body.summary.totalSales).toBe('800.00');
        expect(bizRes.body.summary.orderCount).toBe(1);

        const row1 = (bizRes.body.rows as Array<{ locationId: string; orders: number; sales: string }>).find(
          (r) => r.locationId === loc1.id
        );
        const row2 = (bizRes.body.rows as Array<{ locationId: string; orders: number; sales: string }>).find(
          (r) => r.locationId === loc2.id
        );
        expect(row1?.orders).toBe(1);
        expect(row1?.sales).toBe('800.00');
        expect(row2?.orders).toBe(0);
        expect(row2?.sales).toBe('0.00');

        const filteredBizRes = await request(app)
          .get('/api/v1/reports/business')
          .query({ days: 30, locationId: loc1.id })
          .set('Cookie', cookieHeader);
        expect(filteredBizRes.status).toBe(200);
        expect(filteredBizRes.body.summary.totalSales).toBe('800.00');
        expect(filteredBizRes.body.summary.orderCount).toBe(1);

        const filteredSalesRes = await request(app)
          .get('/api/v1/reports/sales')
          .query({ locationId: loc1.id })
          .set('Cookie', cookieHeader);
        expect(filteredSalesRes.status).toBe(200);
        expect(filteredSalesRes.body.summary.totalSales).toBe('800.00');
        expect(filteredSalesRes.body.summary.orderCount).toBe(1);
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
});
