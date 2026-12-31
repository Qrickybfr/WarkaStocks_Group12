import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

import { app } from '../../app';
import {
  addisDateAndHour,
  runRestockNightly,
  startRestockNightlyScheduler,
} from '../../jobs/restockNightly';
import { prisma } from '../../shared/db';
import { loginAs } from '../../../tests/helpers/auth';
import {
  createTestBusiness,
  createTestCategory,
  createTestLocation,
  createTestProduct,
  createTestUser,
  truncateAllTables,
} from '../../../tests/helpers/factories';
import { computeDemand } from './forecast';
import type { RestockForecastDTO } from './schema';

const DAY = 86_400_000;
const daysAgo = (days: number, from = Date.now()) => new Date(from - days * DAY);

let orderSeq = 0;
async function sell(
  businessId: string,
  userId: string,
  productId: string,
  quantity: number,
  createdAt: Date,
  status: 'COMPLETED' | 'CONFIRMED' | 'PENDING' | 'CANCELLED' = 'COMPLETED'
) {
  orderSeq += 1;
  await prisma.salesOrder.create({
    data: {
      businessId,
      orderNumber: `SO-T-${orderSeq}`,
      total: '0.00',
      status,
      createdBy: userId,
      createdAt,
      items: {
        create: { businessId, productId, quantity, unitPrice: '1.00', lineTotal: '1.00' },
      },
    },
  });
}

async function setup() {
  const biz = await createTestBusiness();
  const loc = await createTestLocation(biz.id);
  const cat = await createTestCategory(biz.id);
  const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
  const auth = await loginAs('BUSINESS_ADMIN', { businessId: biz.id, userId: owner.id });
  const addProduct = async (name: string, onHand: number) => {
    const product = await createTestProduct(biz.id, cat.id, {
      name,
      reorderPoint: 5,
      deliveryTimeDays: 3,
    });
    await prisma.stockLevel.create({
      data: { businessId: biz.id, productId: product.id, locationId: loc.id, quantity: onHand },
    });
    return product;
  };
  return { biz, owner, auth, addProduct };
}

describe('computeDemand', () => {
  it('flags 27 days of history but not 28', () => {
    expect(computeDemand({ daysOfHistory: 27, unitsSold: 54 })).toEqual({
      insufficientHistory: true,
      windowDays: 27,
      avgDailySales: 0,
    });
    expect(computeDemand({ daysOfHistory: 28, unitsSold: 56 })).toEqual({
      insufficientHistory: false,
      windowDays: 28,
      avgDailySales: 2,
    });
  });

  it('caps the averaging window at 56 days', () => {
    expect(computeDemand({ daysOfHistory: 400, unitsSold: 56 })).toMatchObject({
      windowDays: 56,
      avgDailySales: 1,
    });
  });
});

describe('restock runs', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  it('judges history per product and returns the figures behind each recommendation', async () => {
    const { biz, owner, auth, addProduct } = await setup();
    const established = await addProduct('A established', 5);
    const recent = await addProduct('B recent', 50);
    await addProduct('C never sold', 50);

    // Outside the 56-day window: counts towards history, not towards the average.
    await sell(biz.id, owner.id, established.id, 500, daysAgo(90));
    await sell(biz.id, owner.id, established.id, 100, daysAgo(30));
    await sell(biz.id, owner.id, established.id, 12, daysAgo(2), 'CONFIRMED');
    await sell(biz.id, owner.id, established.id, 999, daysAgo(2), 'CANCELLED');
    await sell(biz.id, owner.id, established.id, 999, daysAgo(2), 'PENDING');
    await sell(biz.id, owner.id, recent.id, 40, daysAgo(10));

    const res = await request(app)
      .post('/api/v1/restock/runs')
      .set('Cookie', auth.cookieHeader)
      .expect(201);

    expect(res.body).toMatchObject({
      trigger: 'ON_DEMAND',
      productsEvaluated: 3,
      recommendedCount: 1,
      insufficientHistoryCount: 2,
    });
    const [a, b, c] = res.body.items as RestockForecastDTO[];
    // 112 / 56 = 2 per day; 2 * (3 + 7) - 5 on hand = 15
    expect(a).toMatchObject({
      productId: established.id,
      daysOfHistory: 90,
      windowDays: 56,
      unitsSold: 112,
      avgDailySales: 2,
      leadTimeDays: 3,
      reviewPeriodDays: 7,
      forecastDemand: 20,
      onHand: 5,
      onOrder: 0,
      suggestedQty: 15,
      insufficientHistory: false,
      needsAttention: true,
    });
    // Flagged even though the business itself has 90 days of sales.
    expect(b).toMatchObject({
      insufficientHistory: true,
      daysOfHistory: 10,
      unitsSold: 40,
      suggestedQty: 0,
      needsAttention: false,
    });
    expect(c).toMatchObject({ insufficientHistory: true, daysOfHistory: 0, firstSaleAt: null });

    const latest = await request(app)
      .get('/api/v1/restock/runs/latest')
      .set('Cookie', auth.cookieHeader)
      .expect(200);
    expect(latest.body).toEqual(res.body);

    const audit = await prisma.auditLog.findFirst({ where: { action: 'restock.run' } });
    expect(audit).toMatchObject({ entityId: res.body.id, userId: owner.id });

    // The live list still shows only products needing attention.
    const live = await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', auth.cookieHeader)
      .expect(200);
    expect(live.body.items.map((i: RestockForecastDTO) => i.productId)).toEqual([
      established.id,
    ]);
  });

  it('enforces permissions and tenant isolation', async () => {
    const { biz, auth } = await setup();
    const other = await setup();
    const storekeeper = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const salesRep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const store = await loginAs('STOREKEEPER', { businessId: biz.id, userId: storekeeper.id });
    const sales = await loginAs('SALES_REP', { businessId: biz.id, userId: salesRep.id });
    const run = (cookie: string) =>
      request(app).post('/api/v1/restock/runs').set('Cookie', cookie);
    const latest = (cookie: string) =>
      request(app).get('/api/v1/restock/runs/latest').set('Cookie', cookie);

    await request(app).post('/api/v1/restock/runs').expect(401);
    await run(store.cookieHeader).expect(403);
    await run(sales.cookieHeader).expect(403);
    await latest(auth.cookieHeader).expect(404);

    await run(auth.cookieHeader).expect(201);
    await latest(store.cookieHeader).expect(200);
    await latest(sales.cookieHeader).expect(403);
    await latest(other.auth.cookieHeader).expect(404);
  });

  it('runs nightly once per active business and Addis Ababa date', async () => {
    const { biz } = await setup();
    await setup();
    const suspended = await createTestBusiness({ status: 'SUSPENDED' });
    const night = new Date('2026-12-26T23:30:00Z'); // 02:30 on the 27th in Addis Ababa

    // Overlapping instances must not store the same night twice.
    await Promise.all([runRestockNightly(night), runRestockNightly(night)]);
    expect(await prisma.restockRun.count()).toBe(2);
    expect(await prisma.restockRun.count({ where: { businessId: suspended.id } })).toBe(0);
    expect(await prisma.restockRun.findFirst({ where: { businessId: biz.id } })).toMatchObject({
      trigger: 'NIGHTLY',
      nightlyDate: '2026-12-27',
      createdBy: null,
    });

    expect(await runRestockNightly(night)).toEqual({
      date: '2026-12-27',
      completed: 0,
      failed: 0,
    });
    expect(await runRestockNightly(new Date(night.getTime() + DAY))).toMatchObject({
      date: '2026-12-28',
      completed: 2,
    });
  });

  it('removes runs older than 30 days', async () => {
    await setup();
    await runRestockNightly(daysAgo(31));
    await runRestockNightly(daysAgo(29));
    await runRestockNightly();
    expect(await prisma.restockRun.count()).toBe(2);
  });

  it('scheduler runs when the hour has passed and stops cleanly', async () => {
    await setup();
    const scheduler = startRestockNightlyScheduler(0);
    await vi.waitFor(async () => expect(await prisma.restockRun.count()).toBe(1));
    await scheduler.stop();
  });

  it('scheduler waits until the configured hour', async () => {
    await setup();
    const scheduler = startRestockNightlyScheduler(24);
    await scheduler.stop();
    expect(await prisma.restockRun.count()).toBe(0);
  });

  it('converts to Addis Ababa date and hour', () => {
    expect(addisDateAndHour(new Date('2026-12-31T21:00:00Z'))).toEqual({
      date: '2027-01-01',
      hour: 0,
    });
  });
});

describe('reorder rule', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  it('recommends only at the reorder point and never for a product that stopped selling', async () => {
    const { biz, owner, auth, addProduct } = await setup();
    const above = await addProduct('Above point', 6);
    const stale = await addProduct('Stopped selling', 0);
    await sell(biz.id, owner.id, above.id, 112, daysAgo(40));
    await sell(biz.id, owner.id, stale.id, 500, daysAgo(90));

    const res = await request(app)
      .post('/api/v1/restock/runs')
      .set('Cookie', auth.cookieHeader)
      .expect(201);
    expect(res.body.recommendedCount).toBe(0);
    for (const item of res.body.items as RestockForecastDTO[]) {
      expect(item).toMatchObject({ suggestedQty: 0, needsAttention: false });
    }
  });
});
