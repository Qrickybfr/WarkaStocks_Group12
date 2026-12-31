import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://warka:warka_dev_password@localhost:5433/warka_test?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

import {
  createTestBusiness,
  createTestCategory,
  createTestLocation,
  createTestProduct,
  createTestUser,
  loginAs,
  truncateAllTables,
} from '../../../tests/helpers';
import { app } from '../../app';
import { pool, prisma } from '../../shared/db';
import { createZeroLevelsForLocation } from './service';

async function assertMovementsEqualStock(businessId: string, productId: string, locationId: string) {
  const [level, agg] = await Promise.all([
    prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId, locationId } },
    }),
    prisma.stockMovement.aggregate({
      where: { businessId, productId, locationId },
      _sum: { amount: true },
    }),
  ]);
  expect(agg._sum.amount ?? 0).toBe(level?.quantity ?? 0);
}

describe('stock module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('transfers stock, keeps sum of movements equal to stock, and blocks over-transfer or same location', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER', name: 'Dawit' });
    const depot = await createTestLocation(biz.id, { name: 'Depot', type: 'DEPOT' });
    const showroom = await createTestLocation(biz.id, { name: 'Showroom', type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { sku: 'STK-001' });

    const { cookieHeader } = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: sk.id,
    });

    // Seed initial count via COUNT = 10 at depot
    const initRes = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', cookieHeader)
      .send({
        productId: prod.id,
        locationId: depot.id,
        type: 'COUNT',
        quantity: 10,
        reason: 'Opening inventory',
      });
    expect(initRes.status).toBe(200);
    expect(initRes.body.quantity).toBe(10);
    await assertMovementsEqualStock(biz.id, prod.id, depot.id);

    // Same location -> 400 SAME_LOCATION
    const sameRes = await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', cookieHeader)
      .send({
        productId: prod.id,
        fromLocationId: depot.id,
        toLocationId: depot.id,
        quantity: 2,
        reason: 'Replenish showroom',
      });
    expect(sameRes.status).toBe(400);
    expect(sameRes.body.error.code).toBe('SAME_LOCATION');

    // Transfer 4 from depot to showroom
    const txRes = await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'tx-1')
      .send({
        productId: prod.id,
        fromLocationId: depot.id,
        toLocationId: showroom.id,
        quantity: 4,
        reason: 'Replenish showroom',
      });
    expect(txRes.status).toBe(200);
    expect(txRes.body.fromQuantity).toBe(6);
    expect(txRes.body.toQuantity).toBe(4);

    // Repeated Idempotency-Key returns same result without double transfer
    const replayRes = await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'tx-1')
      .send({
        productId: prod.id,
        fromLocationId: depot.id,
        toLocationId: showroom.id,
        quantity: 4,
        reason: 'Replenish showroom',
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.fromQuantity).toBe(6);

    await assertMovementsEqualStock(biz.id, prod.id, depot.id);
    await assertMovementsEqualStock(biz.id, prod.id, showroom.id);

    // Transfer more than available (7 > 6) -> 409 INSUFFICIENT_STOCK
    const overRes = await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', cookieHeader)
      .send({
        productId: prod.id,
        fromLocationId: depot.id,
        toLocationId: showroom.id,
        quantity: 7,
        reason: 'Replenish showroom',
      });
    expect(overRes.status).toBe(409);
    expect(overRes.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(overRes.body.error.details).toEqual([
      { productId: prod.id, available: 6, requested: 7 },
    ]);

    // GET /stock side by side & GET /stock/movements with user name and quantity/note
    const stockList = await request(app).get('/api/v1/stock').set('Cookie', cookieHeader);
    expect(stockList.status).toBe(200);
    expect(stockList.body.items[0].totalQuantity).toBe(10);

    const movList = await request(app).get('/api/v1/stock/movements').set('Cookie', cookieHeader);
    expect(movList.status).toBe(200);
    expect(movList.body.items[0].userName).toBe('Dawit');
    expect(typeof movList.body.items[0].quantity).toBe('number');
    expect(movList.body.items[0]).toHaveProperty('note');
  });

  it('20 parallel transfers of 1 unit out of 5 units leave exactly 5 successes and stock 0', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const showroom = await createTestLocation(biz.id, { type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { sku: 'RACE-001' });

    const { cookieHeader } = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: sk.id,
    });

    await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', cookieHeader)
      .send({
        productId: prod.id,
        locationId: depot.id,
        type: 'COUNT',
        quantity: 5,
        reason: 'Initial 5 units',
      });

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app)
          .post('/api/v1/stock/transfer')
          .set('Cookie', cookieHeader)
          .send({
            productId: prod.id,
            fromLocationId: depot.id,
            toLocationId: showroom.id,
            quantity: 1,
            reason: 'Replenish showroom',
          })
      )
    );

    const successes = responses.filter((r) => r.status === 200);
    const failures = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(5);
    expect(failures).toHaveLength(15);

    const depotLevel = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    const showroomLevel = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: showroom.id } },
    });

    expect(depotLevel?.quantity).toBe(0);
    expect(showroomLevel?.quantity).toBe(5);
    await assertMovementsEqualStock(biz.id, prod.id, depot.id);
    await assertMovementsEqualStock(biz.id, prod.id, showroom.id);
  }, 15_000);

  it('adjust below zero fails, DAMAGE keeps sum of movements equal to stock, and enforces STOREKEEPER & branch rules', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const depot = await createTestLocation(biz.id, { name: 'Depot', type: 'DEPOT' });
    const showroom = await createTestLocation(biz.id, { name: 'Showroom', type: 'SHOWROOM' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    await prisma.user.update({ where: { id: sk.id }, data: { locationId: depot.id } });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);

    const ownerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const skAuth = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: sk.id,
    });

    // BUSINESS_ADMIN without activeRole cannot adjust or transfer stock
    const ownerAdjRes = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({
        productId: prod.id,
        locationId: depot.id,
        type: 'COUNT',
        quantity: 3,
        reason: 'Owner direct',
      });
    expect(ownerAdjRes.status).toBe(403);
    expect(ownerAdjRes.body.error.code).toBe('FORBIDDEN');

    await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', skAuth.cookieHeader)
      .send({
        productId: prod.id,
        locationId: depot.id,
        type: 'COUNT',
        quantity: 3,
        reason: 'Counted 3',
      });

    // Staff assigned to depot cannot adjust or transfer out of showroom
    const otherBranchAdj = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', skAuth.cookieHeader)
      .send({
        productId: prod.id,
        locationId: showroom.id,
        type: 'COUNT',
        quantity: 2,
        reason: 'Wrong branch',
      });
    expect(otherBranchAdj.status).toBe(403);
    expect(otherBranchAdj.body.error.code).toBe('FORBIDDEN');

    const damageTooMuch = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', skAuth.cookieHeader)
      .send({
        productId: prod.id,
        locationId: depot.id,
        type: 'DAMAGE',
        quantity: 4,
        reason: 'Broken screens',
      });
    expect(damageTooMuch.status).toBe(409);
    expect(damageTooMuch.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(damageTooMuch.body.error.details).toEqual([
      { productId: prod.id, available: 3, requested: 4 },
    ]);

    const validDamage = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', skAuth.cookieHeader)
      .send({
        productId: prod.id,
        locationId: depot.id,
        type: 'DAMAGE',
        quantity: 1,
        reason: 'Water damage',
      });
    expect(validDamage.status).toBe(200);
    expect(validDamage.body.quantity).toBe(2);

    await assertMovementsEqualStock(biz.id, prod.id, depot.id);
  });

  it('SALES_REP can read /stock, cannot read /stock/movements or write stock, and cross-business returns 404', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const repA = await createTestUser({ businessId: bizA.id, role: 'SALES_REP' });
    const skA = await createTestUser({ businessId: bizA.id, role: 'STOREKEEPER' });
    const locA = await createTestLocation(bizA.id);
    const catB = await createTestCategory(bizB.id);
    const prodB = await createTestProduct(bizB.id, catB.id);

    const repAuth = await loginAs('SALES_REP', { businessId: bizA.id, userId: repA.id });
    const skAuth = await loginAs('STOREKEEPER', { businessId: bizA.id, userId: skA.id });

    const readStockRes = await request(app)
      .get('/api/v1/stock')
      .set('Cookie', repAuth.cookieHeader);
    expect(readStockRes.status).toBe(200);

    const movRes = await request(app)
      .get('/api/v1/stock/movements')
      .set('Cookie', repAuth.cookieHeader);
    expect(movRes.status).toBe(403);
    expect(movRes.body.error.code).toBe('FORBIDDEN');

    const adjRes = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', repAuth.cookieHeader)
      .send({
        productId: prodB.id,
        locationId: locA.id,
        type: 'COUNT',
        quantity: 1,
        reason: 'Test',
      });
    expect(adjRes.status).toBe(403);

    const crossBizRes = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', skAuth.cookieHeader)
      .send({
        productId: prodB.id,
        locationId: locA.id,
        type: 'COUNT',
        quantity: 1,
        reason: 'Cross tenant',
      });
    expect(crossBizRes.status).toBe(404);
    expect(crossBizRes.body.error.code).toBe('NOT_FOUND');

    // Verify createZeroLevelsForLocation helper
    const catA = await createTestCategory(bizA.id);
    const prodA = await createTestProduct(bizA.id, catA.id);
    const newLoc = await createTestLocation(bizA.id, { name: 'Branch 2' });
    await prisma.$transaction((tx) => createZeroLevelsForLocation(tx, bizA.id, newLoc.id));

    const zeroLevel = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prodA.id, locationId: newLoc.id } },
    });
    expect(zeroLevel?.quantity).toBe(0);
  });
});

