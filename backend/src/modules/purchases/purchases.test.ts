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
  createTestSupplier,
  createTestUser,
  loginAs,
  truncateAllTables,
} from '../../../tests/helpers';
import { app } from '../../app';
import { pool, prisma } from '../../shared/db';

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

describe('purchases module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('full PO lifecycle DRAFT -> ISSUED -> PARTIALLY_RECEIVED -> RECEIVED with stock rising only on receive', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { sku: 'PO-PROD-1' });
    const sup = await createTestSupplier(biz.id, { name: 'ABC Supplier' });

    const { cookieHeader } = await loginAs('STOREKEEPER', { businessId: biz.id, userId: sk.id });

    // Create DRAFT
    const createRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', cookieHeader)
      .send({
        supplierId: sup.id,
        items: [{ productId: prod.id, quantity: 10, unitCost: '150.00' }],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.poNumber).toBe('PO-000001');
    expect(createRes.body.status).toBe('DRAFT');
    expect(createRes.body.total).toBe('1500.00');
    const poId = createRes.body.id;
    const itemId = createRes.body.items[0].id;

    // Issue: DRAFT -> ISSUED (no stock change)
    const issueRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/issue`)
      .set('Cookie', cookieHeader);
    expect(issueRes.status).toBe(200);
    expect(issueRes.body.status).toBe('ISSUED');

    const levelAfterIssue = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    expect(levelAfterIssue).toBeNull();

    // Partial receive: 4 of 10
    const partialRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'rcv-1')
      .send({
        locationId: depot.id,
        items: [{ itemId, quantity: 4 }],
      });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.status).toBe('PARTIALLY_RECEIVED');
    expect(partialRes.body.items[0].quantityReceived).toBe(4);

    // Same Idempotency-Key does not double-receive: stock and quantityReceived rise once, response matches first
    const replayRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'rcv-1')
      .send({
        locationId: depot.id,
        items: [{ itemId, quantity: 4 }],
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body).toEqual(partialRes.body);
    const levelAfterReplay = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    expect(levelAfterReplay?.quantity).toBe(4);

    // Cancel after partial receive -> 409 PO_NOT_CANCELLABLE
    const cancelAfterPartial = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/cancel`)
      .set('Cookie', cookieHeader);
    expect(cancelAfterPartial.status).toBe(409);
    expect(cancelAfterPartial.body.error.code).toBe('PO_NOT_CANCELLABLE');

    // Over-receive: 7 more (> 6 remaining) -> 409 RECEIVED_EXCEEDS_ORDERED, nothing written
    const overRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'rcv-over')
      .send({
        locationId: depot.id,
        items: [{ itemId, quantity: 7 }],
      });
    expect(overRes.status).toBe(409);
    expect(overRes.body.error.code).toBe('RECEIVED_EXCEEDS_ORDERED');

    const [levelAfterOver, movCountAfterOver, itemAfterOver] = await Promise.all([
      prisma.stockLevel.findUnique({
        where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
      }),
      prisma.stockMovement.count({ where: { businessId: biz.id, productId: prod.id } }),
      prisma.purchaseOrderItem.findUnique({ where: { id: itemId } }),
    ]);
    expect(levelAfterOver?.quantity).toBe(4);
    expect(movCountAfterOver).toBe(1);
    expect(itemAfterOver?.quantityReceived).toBe(4);

    // Receive remaining 6 -> RECEIVED
    const finalRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'rcv-2')
      .send({
        locationId: depot.id,
        items: [{ itemId, quantity: 6 }],
      });
    expect(finalRes.status).toBe(200);
    expect(finalRes.body.status).toBe('RECEIVED');
    expect(finalRes.body.items[0].quantityReceived).toBe(10);

    const levelFinal = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    expect(levelFinal?.quantity).toBe(10);
    await assertMovementsEqualStock(biz.id, prod.id, depot.id);
  });

  it('10 parallel receives that together exceed ordered quantity never exceed it', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);
    const sup = await createTestSupplier(biz.id);

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const createRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', cookieHeader)
      .send({
        supplierId: sup.id,
        items: [{ productId: prod.id, quantity: 4, unitCost: '100.00' }],
      });
    const poId = createRes.body.id;
    const itemId = createRes.body.items[0].id;

    await request(app)
      .post(`/api/v1/purchase-orders/${poId}/issue`)
      .set('Cookie', cookieHeader);

    const responses = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        request(app)
          .post(`/api/v1/purchase-orders/${poId}/receive`)
          .set('Cookie', cookieHeader)
          .set('Idempotency-Key', `par-rcv-${i}`)
          .send({
            locationId: depot.id,
            items: [{ itemId, quantity: 1 }],
          })
      )
    );

    const successes = responses.filter((r) => r.status === 200);
    const failures = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(4);
    expect(failures).toHaveLength(6);

    const poItem = await prisma.purchaseOrderItem.findUnique({ where: { id: itemId } });
    expect(poItem?.quantityReceived).toBe(4);

    const level = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    expect(level?.quantity).toBe(4);
    await assertMovementsEqualStock(biz.id, prod.id, depot.id);
  });

  it('returns 403 for SALES_REP and 404 for cross-business supplier, PO, and product', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const repA = await createTestUser({ businessId: bizA.id, role: 'SALES_REP' });
    const skA = await createTestUser({ businessId: bizA.id, role: 'STOREKEEPER' });
    const skB = await createTestUser({ businessId: bizB.id, role: 'STOREKEEPER' });
    const catA = await createTestCategory(bizA.id);
    const catB = await createTestCategory(bizB.id);
    const prodA = await createTestProduct(bizA.id, catA.id);
    const prodB = await createTestProduct(bizB.id, catB.id);
    const supA = await createTestSupplier(bizA.id);
    const supB = await createTestSupplier(bizB.id);

    const repAuth = await loginAs('SALES_REP', { businessId: bizA.id, userId: repA.id });
    const skAAuth = await loginAs('STOREKEEPER', { businessId: bizA.id, userId: skA.id });
    const skBAuth = await loginAs('STOREKEEPER', { businessId: bizB.id, userId: skB.id });

    // SALES_REP gets 403
    const repRes = await request(app)
      .get('/api/v1/purchase-orders')
      .set('Cookie', repAuth.cookieHeader);
    expect(repRes.status).toBe(403);
    expect(repRes.body.error.code).toBe('FORBIDDEN');

    // Create PO in bizB
    const poB = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', skBAuth.cookieHeader)
      .send({
        supplierId: supB.id,
        items: [{ productId: prodB.id, quantity: 2, unitCost: '50.00' }],
      });
    expect(poB.status).toBe(201);

    // Cross-business PO -> 404
    const crossPO = await request(app)
      .get(`/api/v1/purchase-orders/${poB.body.id}`)
      .set('Cookie', skAAuth.cookieHeader);
    expect(crossPO.status).toBe(404);
    expect(crossPO.body.error.code).toBe('NOT_FOUND');

    // Cross-business supplier -> 404
    const crossSup = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', skAAuth.cookieHeader)
      .send({
        supplierId: supB.id,
        items: [{ productId: prodA.id, quantity: 2, unitCost: '50.00' }],
      });
    expect(crossSup.status).toBe(404);
    expect(crossSup.body.error.code).toBe('NOT_FOUND');

    // Cross-business product -> 404
    const crossProd = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', skAAuth.cookieHeader)
      .send({
        supplierId: supA.id,
        items: [{ productId: prodB.id, quantity: 2, unitCost: '50.00' }],
      });
    expect(crossProd.status).toBe(404);
    expect(crossProd.body.error.code).toBe('NOT_FOUND');
  });

  it('rolls back entire receive transaction when one item exceeds ordered quantity', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const p1 = await createTestProduct(biz.id, cat.id);
    const p2 = await createTestProduct(biz.id, cat.id);
    const sup = await createTestSupplier(biz.id);
    const { cookieHeader } = await loginAs('STOREKEEPER', { businessId: biz.id, userId: sk.id });

    const poRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', cookieHeader)
      .send({
        supplierId: sup.id,
        items: [
          { productId: p1.id, quantity: 5, unitCost: '10.00' },
          { productId: p2.id, quantity: 2, unitCost: '20.00' },
        ],
      });
    const poId = poRes.body.id;
    const item1 = poRes.body.items.find((i: { productId: string }) => i.productId === p1.id);
    const item2 = poRes.body.items.find((i: { productId: string }) => i.productId === p2.id);

    await request(app)
      .post(`/api/v1/purchase-orders/${poId}/issue`)
      .set('Cookie', cookieHeader);

    const failRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'multi-over')
      .send({
        locationId: depot.id,
        items: [
          { itemId: item1.id, quantity: 3 },
          { itemId: item2.id, quantity: 5 },
        ],
      });

    expect(failRes.status).toBe(409);
    expect(failRes.body.error.code).toBe('RECEIVED_EXCEEDS_ORDERED');

    const [levelsCount, movementsCount, poAfter] = await Promise.all([
      prisma.stockLevel.count({ where: { businessId: biz.id } }),
      prisma.stockMovement.count({ where: { businessId: biz.id } }),
      prisma.purchaseOrder.findUnique({
        where: { id: poId },
        include: { items: true },
      }),
    ]);
    expect(levelsCount).toBe(0);
    expect(movementsCount).toBe(0);
    expect(poAfter?.status).toBe('ISSUED');
    expect(poAfter?.items.every((i) => i.quantityReceived === 0)).toBe(true);
  });
});

