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
  createTestCustomer,
  createTestLocation,
  createTestProduct,
  createTestUser,
  loginAs,
  truncateAllTables,
} from '../../../tests/helpers';
import { app } from '../../app';
import { pool, prisma } from '../../shared/db';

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

describe('orders module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('creates order (stock drops, movements sum matches stock), ignores client price tampering, and supports walk-in', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const loc = await createTestLocation(biz.id, { type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { price: '250.00' });
    const cust = await createTestCustomer(biz.id, { name: 'Abebe' });
    await seedStock(biz.id, prod.id, loc.id, rep.id, 10);

    const { cookieHeader } = await loginAs('SALES_REP', { businessId: biz.id, userId: rep.id });

    // Price tampering attempt in body is ignored; server uses 250.00
    const res = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'ord-1')
      .send({
        locationId: loc.id,
        customerId: cust.id,
        items: [{ productId: prod.id, quantity: 3, unitPrice: '1.00', price: '1.00' }],
      });

    expect(res.status).toBe(201);
    expect(res.body.orderNumber).toBe('SO-000001');
    expect(res.body.status).toBe('CONFIRMED');
    expect(res.body.total).toBe('750.00');
    expect(res.body.items[0].unitPrice).toBe('250.00');
    expect(res.body.items[0].lineTotal).toBe('750.00');
    expect(res.body.customer.name).toBe('Abebe');

    await assertMovementsEqualStock(biz.id, prod.id, loc.id);

    // Same Idempotency-Key returns same order and deducts once
    const replayRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'ord-1')
      .send({
        locationId: loc.id,
        customerId: cust.id,
        items: [{ productId: prod.id, quantity: 3 }],
      });
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.id).toBe(res.body.id);

    const levelAfterReplay = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: loc.id } },
    });
    expect(levelAfterReplay?.quantity).toBe(7);

    // Walk-in order (no customerId)
    const walkInRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'ord-walkin')
      .send({
        locationId: loc.id,
        items: [{ productId: prod.id, quantity: 2 }],
      });
    expect(walkInRes.status).toBe(201);
    expect(walkInRes.body.customerId).toBeNull();
    expect(walkInRes.body.customer).toBeNull();
    expect(walkInRes.body.total).toBe('500.00');

    // Duplicate productId rejected
    const dupProdRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'ord-dup')
      .send({
        locationId: loc.id,
        items: [
          { productId: prod.id, quantity: 1 },
          { productId: prod.id, quantity: 1 },
        ],
      });
    expect(dupProdRes.status).toBe(400);
    expect(dupProdRes.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('returns 409 INSUFFICIENT_STOCK with nothing written when stock is too low', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const loc = await createTestLocation(biz.id);
    const cat = await createTestCategory(biz.id);
    const p1 = await createTestProduct(biz.id, cat.id, { price: '100.00' });
    const p2 = await createTestProduct(biz.id, cat.id, { price: '100.00' });
    await seedStock(biz.id, p1.id, loc.id, owner.id, 10);
    await seedStock(biz.id, p2.id, loc.id, owner.id, 1);

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const res = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'ord-fail')
      .send({
        locationId: loc.id,
        items: [
          { productId: p1.id, quantity: 2 },
          { productId: p2.id, quantity: 5 },
        ],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');

    // Nothing written: no orders, p1 stock still 10
    const [orderCount, p1Level] = await Promise.all([
      prisma.salesOrder.count({ where: { businessId: biz.id } }),
      prisma.stockLevel.findUnique({
        where: { productId_locationId: { productId: p1.id, locationId: loc.id } },
      }),
    ]);
    expect(orderCount).toBe(0);
    expect(p1Level?.quantity).toBe(10);
  });

  it('20 parallel orders of 1 unit against 5 units give exactly 5 successes, stock 0, and gap-free unique order numbers', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const loc = await createTestLocation(biz.id);
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { price: '50.00' });
    await seedStock(biz.id, prod.id, loc.id, rep.id, 5);

    const { cookieHeader } = await loginAs('SALES_REP', { businessId: biz.id, userId: rep.id });

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        request(app)
          .post('/api/v1/orders')
          .set('Cookie', cookieHeader)
          .set('Idempotency-Key', `parallel-${i}`)
          .send({
            locationId: loc.id,
            items: [{ productId: prod.id, quantity: 1 }],
          })
      )
    );

    const successes = responses.filter((r) => r.status === 201);
    const failures = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(5);
    expect(failures).toHaveLength(15);

    const orderNumbers = successes.map((r) => r.body.orderNumber).sort();
    expect(orderNumbers).toEqual([
      'SO-000001',
      'SO-000002',
      'SO-000003',
      'SO-000004',
      'SO-000005',
    ]);

    const level = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: loc.id } },
    });
    expect(level?.quantity).toBe(0);
    await assertMovementsEqualStock(biz.id, prod.id, loc.id);
  });

  it('cancels CONFIRMED order (restores stock) and rejects cancelling a COMPLETED order with 409 ORDER_NOT_CANCELLABLE', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const loc = await createTestLocation(biz.id);
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { price: '100.00' });
    await seedStock(biz.id, prod.id, loc.id, owner.id, 10);

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const ord1 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'c-1')
      .send({ locationId: loc.id, items: [{ productId: prod.id, quantity: 4 }] });
    expect(ord1.status).toBe(201);

    const cancelRes = await request(app)
      .post(`/api/v1/orders/${ord1.body.id}/cancel`)
      .set('Cookie', cookieHeader);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.status).toBe('CANCELLED');

    const levelAfterCancel = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: loc.id } },
    });
    expect(levelAfterCancel?.quantity).toBe(10);
    await assertMovementsEqualStock(biz.id, prod.id, loc.id);

    // Create second order, complete it, then try to cancel -> 409 ORDER_NOT_CANCELLABLE
    const ord2 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'c-2')
      .send({ locationId: loc.id, items: [{ productId: prod.id, quantity: 2 }] });
    expect(ord2.status).toBe(201);

    const completeRes = await request(app)
      .post(`/api/v1/orders/${ord2.body.id}/complete`)
      .set('Cookie', cookieHeader);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.status).toBe('COMPLETED');

    const cancelCompletedRes = await request(app)
      .post(`/api/v1/orders/${ord2.body.id}/cancel`)
      .set('Cookie', cookieHeader);
    expect(cancelCompletedRes.status).toBe(409);
    expect(cancelCompletedRes.body.error.code).toBe('ORDER_NOT_CANCELLABLE');
  });

  it('returns 403 for STOREKEEPER on orders and 404 for cross-business customer, order, and product', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const skA = await createTestUser({ businessId: bizA.id, role: 'STOREKEEPER' });
    const repA = await createTestUser({ businessId: bizA.id, role: 'SALES_REP' });
    const repB = await createTestUser({ businessId: bizB.id, role: 'SALES_REP' });
    const locA = await createTestLocation(bizA.id);
    const locB = await createTestLocation(bizB.id);
    const catA = await createTestCategory(bizA.id);
    const catB = await createTestCategory(bizB.id);
    const prodA = await createTestProduct(bizA.id, catA.id);
    const prodB = await createTestProduct(bizB.id, catB.id);
    const custB = await createTestCustomer(bizB.id);
    await seedStock(bizB.id, prodB.id, locB.id, repB.id, 5);

    const skAuth = await loginAs('STOREKEEPER', { businessId: bizA.id, userId: skA.id });
    const repAAuth = await loginAs('SALES_REP', { businessId: bizA.id, userId: repA.id });
    const repBAuth = await loginAs('SALES_REP', { businessId: bizB.id, userId: repB.id });

    // STOREKEEPER gets 403 on orders
    const skRes = await request(app)
      .get('/api/v1/orders')
      .set('Cookie', skAuth.cookieHeader);
    expect(skRes.status).toBe(403);
    expect(skRes.body.error.code).toBe('FORBIDDEN');

    // Create order in bizB
    const ordB = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', repBAuth.cookieHeader)
      .set('Idempotency-Key', 'b-1')
      .send({ locationId: locB.id, items: [{ productId: prodB.id, quantity: 1 }] });
    expect(ordB.status).toBe(201);

    // Cross-business order -> 404
    const crossOrd = await request(app)
      .get(`/api/v1/orders/${ordB.body.id}`)
      .set('Cookie', repAAuth.cookieHeader);
    expect(crossOrd.status).toBe(404);
    expect(crossOrd.body.error.code).toBe('NOT_FOUND');

    // Cross-business product in order -> 404
    const crossProd = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', repAAuth.cookieHeader)
      .set('Idempotency-Key', 'cross-prod')
      .send({ locationId: locA.id, items: [{ productId: prodB.id, quantity: 1 }] });
    expect(crossProd.status).toBe(404);
    expect(crossProd.body.error.code).toBe('NOT_FOUND');

    // Cross-business customer in order -> 404
    const crossCust = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', repAAuth.cookieHeader)
      .set('Idempotency-Key', 'cross-cust')
      .send({
        locationId: locA.id,
        customerId: custB.id,
        items: [{ productId: prodA.id, quantity: 1 }],
      });
    expect(crossCust.status).toBe(404);
    expect(crossCust.body.error.code).toBe('NOT_FOUND');
  });

  it('includes locationId on create, get, list across branches, complete, cancel, and null when no movement exists', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const branch1 = await createTestLocation(biz.id, { name: 'Branch 1', type: 'SHOWROOM' });
    const branch2 = await createTestLocation(biz.id, { name: 'Branch 2', type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { price: '100.00' });

    await seedStock(biz.id, prod.id, branch1.id, owner.id, 10);
    await seedStock(biz.id, prod.id, branch2.id, owner.id, 10);

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const ord1 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'loc-ord-1')
      .send({ locationId: branch1.id, items: [{ productId: prod.id, quantity: 1 }] });
    expect(ord1.status).toBe(201);
    expect(ord1.body.locationId).toBe(branch1.id);

    const ord2 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'loc-ord-2')
      .send({ locationId: branch2.id, items: [{ productId: prod.id, quantity: 2 }] });
    expect(ord2.status).toBe(201);
    expect(ord2.body.locationId).toBe(branch2.id);

    // Order with no SALE stock movement
    const orphanOrder = await prisma.salesOrder.create({
      data: {
        businessId: biz.id,
        orderNumber: 'SO-999999',
        total: '100.00',
        status: 'PENDING',
        createdBy: owner.id,
      },
    });

    const getRes = await request(app)
      .get(`/api/v1/orders/${ord1.body.id}`)
      .set('Cookie', cookieHeader);
    expect(getRes.status).toBe(200);
    expect(getRes.body.locationId).toBe(branch1.id);

    const getOrphanRes = await request(app)
      .get(`/api/v1/orders/${orphanOrder.id}`)
      .set('Cookie', cookieHeader);
    expect(getOrphanRes.status).toBe(200);
    expect(getOrphanRes.body.locationId).toBeNull();

    const listRes = await request(app)
      .get('/api/v1/orders')
      .set('Cookie', cookieHeader);
    expect(listRes.status).toBe(200);
    const byId = new Map<string, string | null>(
      listRes.body.items.map((item: { id: string; locationId: string | null }) => [
        item.id,
        item.locationId,
      ])
    );
    expect(byId.get(ord1.body.id)).toBe(branch1.id);
    expect(byId.get(ord2.body.id)).toBe(branch2.id);
    expect(byId.get(orphanOrder.id)).toBeNull();

    const completeRes = await request(app)
      .post(`/api/v1/orders/${ord1.body.id}/complete`)
      .set('Cookie', cookieHeader);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.locationId).toBe(branch1.id);

    const cancelRes = await request(app)
      .post(`/api/v1/orders/${ord2.body.id}/cancel`)
      .set('Cookie', cookieHeader);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.locationId).toBe(branch2.id);
  });

  it('allows SALES_REP with no branch set (locationId null) on any branch, and restricts assigned SALES_REP to own branch', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const branch1 = await createTestLocation(biz.id, { name: 'Branch 1', type: 'SHOWROOM' });
    const branch2 = await createTestLocation(biz.id, { name: 'Branch 2', type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { price: '100.00' });

    await prisma.stockLevel.createMany({
      data: [
        { businessId: biz.id, productId: prod.id, locationId: branch1.id, quantity: 10 },
        { businessId: biz.id, productId: prod.id, locationId: branch2.id, quantity: 10 },
      ],
    });

    const unassignedRep = await createTestUser({
      businessId: biz.id,
      email: 'unassigned-rep@orders.et',
      role: 'SALES_REP',
    });
    const assignedRep = await createTestUser({
      businessId: biz.id,
      email: 'assigned-rep@orders.et',
      role: 'SALES_REP',
    });
    await prisma.user.update({
      where: { id: assignedRep.id },
      data: { locationId: branch1.id },
    });

    const unassignedAuth = await loginAs('SALES_REP', {
      businessId: biz.id,
      userId: unassignedRep.id,
    });
    const assignedAuth = await loginAs('SALES_REP', {
      businessId: biz.id,
      userId: assignedRep.id,
    });

    // Unassigned SALES_REP (locationId: null) can create orders in both branch1 and branch2
    const ordB1 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', unassignedAuth.cookieHeader)
      .set('Idempotency-Key', 'rep-unassigned-b1')
      .send({
        locationId: branch1.id,
        items: [{ productId: prod.id, quantity: 1 }],
      });
    expect(ordB1.status).toBe(201);
    expect(ordB1.body.locationId).toBe(branch1.id);

    const ordB2 = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', unassignedAuth.cookieHeader)
      .set('Idempotency-Key', 'rep-unassigned-b2')
      .send({
        locationId: branch2.id,
        items: [{ productId: prod.id, quantity: 1 }],
      });
    expect(ordB2.status).toBe(201);
    expect(ordB2.body.locationId).toBe(branch2.id);

    // Assigned SALES_REP (locationId: branch1) can create in branch1, gets 403 on branch2
    const okAssigned = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', assignedAuth.cookieHeader)
      .set('Idempotency-Key', 'rep-assigned-b1')
      .send({
        locationId: branch1.id,
        items: [{ productId: prod.id, quantity: 1 }],
      });
    expect(okAssigned.status).toBe(201);

    const blockedAssigned = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', assignedAuth.cookieHeader)
      .set('Idempotency-Key', 'rep-assigned-b2')
      .send({
        locationId: branch2.id,
        items: [{ productId: prod.id, quantity: 1 }],
      });
    expect(blockedAssigned.status).toBe(403);
    expect(blockedAssigned.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects deactivated products and deactivated locations when creating an order', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const activeLoc = await createTestLocation(biz.id, { name: 'Active', type: 'SHOWROOM' });
    const inactiveLoc = await createTestLocation(biz.id, { name: 'Closed', type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const activeProd = await createTestProduct(biz.id, cat.id, { sku: 'ACT-1', price: '100.00' });
    const inactiveProd = await createTestProduct(biz.id, cat.id, { sku: 'INA-1', price: '100.00' });

    await seedStock(biz.id, activeProd.id, activeLoc.id, rep.id, 10);
    await seedStock(biz.id, activeProd.id, inactiveLoc.id, rep.id, 10);
    await seedStock(biz.id, inactiveProd.id, activeLoc.id, rep.id, 10);

    await prisma.location.update({
      where: { id: inactiveLoc.id },
      data: { active: false },
    });
    await prisma.product.update({
      where: { id: inactiveProd.id },
      data: { active: false },
    });

    const { cookieHeader } = await loginAs('SALES_REP', { businessId: biz.id, userId: rep.id });

    const locRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'inactive-loc-ord')
      .send({
        locationId: inactiveLoc.id,
        items: [{ productId: activeProd.id, quantity: 1 }],
      });
    expect(locRes.status).toBe(400);
    expect(locRes.body.error.code).toBe('VALIDATION_FAILED');

    const prodRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'inactive-prod-ord')
      .send({
        locationId: activeLoc.id,
        items: [{ productId: inactiveProd.id, quantity: 1 }],
      });
    expect(prodRes.status).toBe(400);
    expect(prodRes.body.error.code).toBe('VALIDATION_FAILED');
  });
});

