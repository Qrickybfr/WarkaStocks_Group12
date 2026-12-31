import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value-at-least-32-chars';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

import { app } from '../src/app';
import { pool, prisma } from '../src/shared/db';
import { AppError } from '../src/shared/errors';
import { runIdempotent } from '../src/shared/idempotency';
import {
  createTestBusiness,
  createTestCategory,
  createTestLocation,
  createTestProduct,
  createTestSupplier,
  createTestUser,
  loginAs,
  truncateAllTables,
} from './helpers';

async function seedStock(
  businessId: string,
  productId: string,
  locationId: string,
  userId: string,
  quantity: number
) {
  await prisma.stockLevel.upsert({
    where: { productId_locationId: { productId, locationId } },
    update: { quantity },
    create: { businessId, productId, locationId, quantity },
  });
  await prisma.stockMovement.create({
    data: {
      businessId,
      productId,
      locationId,
      type: 'RECEIPT',
      amount: quantity,
      reason: 'Seed stock',
      userId,
    },
  });
}

describe('idempotency concurrency and retry (warka_stocks_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('concurrent POST /orders with the same Idempotency-Key creates only one order and deducts stock once', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const loc = await createTestLocation(biz.id, { type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { price: '100.00' });
    await seedStock(biz.id, prod.id, loc.id, rep.id, 10);

    const { cookieHeader } = await loginAs('SALES_REP', { businessId: biz.id, userId: rep.id });

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/orders')
        .set('Cookie', cookieHeader)
        .set('Idempotency-Key', 'dup-order-key')
        .send({ locationId: loc.id, items: [{ productId: prod.id, quantity: 3 }] }),
      request(app)
        .post('/api/v1/orders')
        .set('Cookie', cookieHeader)
        .set('Idempotency-Key', 'dup-order-key')
        .send({ locationId: loc.id, items: [{ productId: prod.id, quantity: 3 }] }),
    ]);

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r1.body.id).toBe(r2.body.id);

    const orderCount = await prisma.salesOrder.count({ where: { businessId: biz.id } });
    expect(orderCount).toBe(1);

    const level = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: loc.id } },
    });
    expect(level?.quantity).toBe(7);

    const movSum = await prisma.stockMovement.aggregate({
      where: { businessId: biz.id, productId: prod.id, locationId: loc.id },
      _sum: { amount: true },
    });
    expect(movSum._sum.amount).toBe(7);
  });

  it('failed POST /orders does not burn the Idempotency-Key so retry succeeds', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const loc = await createTestLocation(biz.id, { type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { price: '50.00' });
    await seedStock(biz.id, prod.id, loc.id, rep.id, 1);

    const { cookieHeader } = await loginAs('SALES_REP', { businessId: biz.id, userId: rep.id });

    const failRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'retry-order-key')
      .send({ locationId: loc.id, items: [{ productId: prod.id, quantity: 5 }] });
    expect(failRes.status).toBe(409);

    await seedStock(biz.id, prod.id, loc.id, rep.id, 10);

    const retryRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'retry-order-key')
      .send({ locationId: loc.id, items: [{ productId: prod.id, quantity: 5 }] });
    expect(retryRes.status).toBe(201);
    expect(retryRes.body.items[0].quantity).toBe(5);
  });

  it('concurrent POST /purchase-orders/:id/receive with the same Idempotency-Key receives stock once', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);
    const sup = await createTestSupplier(biz.id);

    const { cookieHeader: ownerCookie } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const { cookieHeader: skCookie } = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: sk.id,
    });

    const poRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerCookie)
      .send({
        supplierId: sup.id,
        locationId: depot.id,
        items: [{ productId: prod.id, quantity: 10, unitCost: '20.00' }],
      });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.id as string;
    const itemId = poRes.body.items[0].id as string;

    await request(app)
      .post(`/api/v1/purchase-orders/${poId}/issue`)
      .set('Cookie', ownerCookie)
      .expect(200);

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/api/v1/purchase-orders/${poId}/receive`)
        .set('Cookie', skCookie)
        .set('Idempotency-Key', 'dup-rcv-key')
        .send({ locationId: depot.id, items: [{ itemId, quantity: 4 }] }),
      request(app)
        .post(`/api/v1/purchase-orders/${poId}/receive`)
        .set('Cookie', skCookie)
        .set('Idempotency-Key', 'dup-rcv-key')
        .send({ locationId: depot.id, items: [{ itemId, quantity: 4 }] }),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.items[0].quantityReceived).toBe(4);
    expect(r2.body.items[0].quantityReceived).toBe(4);

    const level = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    expect(level?.quantity).toBe(4);
  });

  it('failed PO receive does not burn Idempotency-Key so retry succeeds', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);
    const sup = await createTestSupplier(biz.id);

    const { cookieHeader: ownerCookie } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const { cookieHeader: skCookie } = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: (await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' })).id,
    });

    const poRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerCookie)
      .send({
        supplierId: sup.id,
        locationId: depot.id,
        items: [{ productId: prod.id, quantity: 5, unitCost: '20.00' }],
      });
    const poId = poRes.body.id as string;
    const itemId = poRes.body.items[0].id as string;
    await request(app)
      .post(`/api/v1/purchase-orders/${poId}/issue`)
      .set('Cookie', ownerCookie)
      .expect(200);

    const failRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', skCookie)
      .set('Idempotency-Key', 'retry-rcv-key')
      .send({ locationId: depot.id, items: [{ itemId, quantity: 99 }] });
    expect(failRes.status).toBe(409);

    const retryRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', skCookie)
      .set('Idempotency-Key', 'retry-rcv-key')
      .send({ locationId: depot.id, items: [{ itemId, quantity: 5 }] });
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.status).toBe('RECEIVED');
  });

  it('concurrent POST /stock/transfer with the same Idempotency-Key transfers once', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const depot = await createTestLocation(biz.id, { name: 'Depot', type: 'DEPOT' });
    const showroom = await createTestLocation(biz.id, { name: 'Showroom', type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);
    await seedStock(biz.id, prod.id, depot.id, sk.id, 10);

    const { cookieHeader } = await loginAs('STOREKEEPER', { businessId: biz.id, userId: sk.id });

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/stock/transfer')
        .set('Cookie', cookieHeader)
        .set('Idempotency-Key', 'dup-tx-key')
        .send({
          productId: prod.id,
          fromLocationId: depot.id,
          toLocationId: showroom.id,
          quantity: 4,
          reason: 'Replenish showroom',
        }),
      request(app)
        .post('/api/v1/stock/transfer')
        .set('Cookie', cookieHeader)
        .set('Idempotency-Key', 'dup-tx-key')
        .send({
          productId: prod.id,
          fromLocationId: depot.id,
          toLocationId: showroom.id,
          quantity: 4,
          reason: 'Replenish showroom',
        }),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.fromQuantity).toBe(6);
    expect(r2.body.fromQuantity).toBe(6);
    expect(r1.body.toQuantity).toBe(4);
    expect(r2.body.toQuantity).toBe(4);

    const depotLevel = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    const showroomLevel = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: showroom.id } },
    });
    expect(depotLevel?.quantity).toBe(6);
    expect(showroomLevel?.quantity).toBe(4);
  });

  it('concurrent POST /stock/adjust with the same Idempotency-Key applies once', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);
    await seedStock(biz.id, prod.id, depot.id, sk.id, 10);

    const { cookieHeader } = await loginAs('STOREKEEPER', { businessId: biz.id, userId: sk.id });

    const [r1, r2] = await Promise.all([
      request(app)
        .post('/api/v1/stock/adjust')
        .set('Cookie', cookieHeader)
        .set('Idempotency-Key', 'dup-adj-key')
        .send({
          productId: prod.id,
          locationId: depot.id,
          type: 'DAMAGE',
          quantity: 3,
          reason: 'Broken boxes',
        }),
      request(app)
        .post('/api/v1/stock/adjust')
        .set('Cookie', cookieHeader)
        .set('Idempotency-Key', 'dup-adj-key')
        .send({
          productId: prod.id,
          locationId: depot.id,
          type: 'DAMAGE',
          quantity: 3,
          reason: 'Broken boxes',
        }),
    ]);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1.body.quantity).toBe(7);
    expect(r2.body.quantity).toBe(7);

    const level = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    expect(level?.quantity).toBe(7);

    const movSum = await prisma.stockMovement.aggregate({
      where: { businessId: biz.id, productId: prod.id, locationId: depot.id },
      _sum: { amount: true },
    });
    expect(movSum._sum.amount).toBe(7);
  });

  it('failed POST /stock/transfer and POST /stock/adjust allow retry with the same key', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const depot = await createTestLocation(biz.id, { name: 'Depot', type: 'DEPOT' });
    const showroom = await createTestLocation(biz.id, { name: 'Showroom', type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);
    await seedStock(biz.id, prod.id, depot.id, sk.id, 1);

    const { cookieHeader } = await loginAs('STOREKEEPER', { businessId: biz.id, userId: sk.id });

    await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'retry-tx-key')
      .send({
        productId: prod.id,
        fromLocationId: depot.id,
        toLocationId: showroom.id,
        quantity: 5,
        reason: 'Replenish showroom',
      })
      .expect(409);

    await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'retry-adj-key')
      .send({
        productId: prod.id,
        locationId: depot.id,
        type: 'DAMAGE',
        quantity: 5,
        reason: 'Damaged',
      })
      .expect(409);

    await seedStock(biz.id, prod.id, depot.id, sk.id, 10);

    await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'retry-tx-key')
      .send({
        productId: prod.id,
        fromLocationId: depot.id,
        toLocationId: showroom.id,
        quantity: 5,
        reason: 'Replenish showroom',
      })
      .expect(200);

    await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'retry-adj-key')
      .send({
        productId: prod.id,
        locationId: depot.id,
        type: 'DAMAGE',
        quantity: 5,
        reason: 'Damaged',
      })
      .expect(200);
  });

  it('rolls back cleanly, returns 504 REQUEST_TIMEOUT on transaction timeout, and allows retry', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const ctx = { businessId: biz.id, userId: rep.id, role: 'SALES_REP' as const };

    await expect(
      runIdempotent(
        ctx,
        'timeout-key',
        'POST /api/v1/orders',
        async (tx) => {
          await tx!.$executeRawUnsafe('SELECT pg_sleep(0.5)');
          return { ok: true };
        },
        { timeout: 150, maxWait: 1000 }
      )
    ).rejects.toMatchObject({
      name: 'AppError',
      code: 'REQUEST_TIMEOUT',
      status: 504,
    } satisfies Partial<AppError>);

    const rows = await prisma.idempotencyKey.count({ where: { key: 'timeout-key' } });
    expect(rows).toBe(0);

    const retried = await runIdempotent(ctx, 'timeout-key', 'POST /api/v1/orders', async () => ({
      ok: 'retried',
    }));
    expect(retried).toEqual({ ok: 'retried' });
  });

  it('coalesces simultaneous duplicate requests so handler executes once and pool is not starved', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const ctx = { businessId: biz.id, userId: rep.id, role: 'SALES_REP' as const };
    let executions = 0;

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        runIdempotent(ctx, 'singleflight-key', 'POST /api/v1/orders', async (tx) => {
          executions += 1;
          await tx!.$executeRawUnsafe('SELECT pg_sleep(0.15)');
          return { executions };
        })
      )
    );

    expect(executions).toBe(1);
    for (const r of results) {
      expect(r).toEqual({ executions: 1 });
    }
  });
});
