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
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { sku: 'PO-PROD-1' });
    const sup = await createTestSupplier(biz.id, { name: 'ABC Supplier' });

    const { cookieHeader: ownerCookie } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const { cookieHeader: skCookie } = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: sk.id,
    });

    // Create DRAFT (single-branch business defaults locationId to depot.id)
    const createRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerCookie)
      .send({
        supplierId: sup.id,
        items: [{ productId: prod.id, quantity: 10, unitCost: '150.00' }],
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.poNumber).toBe('PO-000001');
    expect(createRes.body.locationId).toBe(depot.id);
    expect(createRes.body.status).toBe('DRAFT');
    expect(createRes.body.total).toBe('1500.00');
    const poId = createRes.body.id;
    const itemId = createRes.body.items[0].id;

    // Issue: DRAFT -> ISSUED (no stock change)
    const issueRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/issue`)
      .set('Cookie', ownerCookie);
    expect(issueRes.status).toBe(200);
    expect(issueRes.body.status).toBe('ISSUED');

    const levelAfterIssue = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    expect(levelAfterIssue).toBeNull();

    // Partial receive by STOREKEEPER (omitting locationId uses po.locationId): 4 of 10
    const partialRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', skCookie)
      .set('Idempotency-Key', 'rcv-1')
      .send({
        items: [{ itemId, quantity: 4 }],
      });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.status).toBe('PARTIALLY_RECEIVED');
    expect(partialRes.body.items[0].quantityReceived).toBe(4);

    // Same Idempotency-Key does not double-receive: stock and quantityReceived rise once, response matches first
    const replayRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', skCookie)
      .set('Idempotency-Key', 'rcv-1')
      .send({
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
      .set('Cookie', ownerCookie);
    expect(cancelAfterPartial.status).toBe(409);
    expect(cancelAfterPartial.body.error.code).toBe('PO_NOT_CANCELLABLE');

    // Over-receive: 7 more (> 6 remaining) -> 409 RECEIVED_EXCEEDS_ORDERED, nothing written
    const overRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', skCookie)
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
      .set('Cookie', skCookie)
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
    const ownerA = await createTestUser({ businessId: bizA.id, role: 'BUSINESS_ADMIN' });
    const ownerB = await createTestUser({ businessId: bizB.id, role: 'BUSINESS_ADMIN' });
    await createTestLocation(bizA.id, { type: 'DEPOT' });
    await createTestLocation(bizB.id, { type: 'DEPOT' });
    const catA = await createTestCategory(bizA.id);
    const catB = await createTestCategory(bizB.id);
    const prodA = await createTestProduct(bizA.id, catA.id);
    const prodB = await createTestProduct(bizB.id, catB.id);
    const supA = await createTestSupplier(bizA.id);
    const supB = await createTestSupplier(bizB.id);

    const repAuth = await loginAs('SALES_REP', { businessId: bizA.id, userId: repA.id });
    const ownerAAuth = await loginAs('BUSINESS_ADMIN', { businessId: bizA.id, userId: ownerA.id });
    const ownerBAuth = await loginAs('BUSINESS_ADMIN', { businessId: bizB.id, userId: ownerB.id });

    // SALES_REP gets 403
    const repRes = await request(app)
      .get('/api/v1/purchase-orders')
      .set('Cookie', repAuth.cookieHeader);
    expect(repRes.status).toBe(403);
    expect(repRes.body.error.code).toBe('FORBIDDEN');

    // Create PO in bizB
    const poB = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerBAuth.cookieHeader)
      .send({
        supplierId: supB.id,
        items: [{ productId: prodB.id, quantity: 2, unitCost: '50.00' }],
      });
    expect(poB.status).toBe(201);

    // Cross-business PO -> 404
    const crossPO = await request(app)
      .get(`/api/v1/purchase-orders/${poB.body.id}`)
      .set('Cookie', ownerAAuth.cookieHeader);
    expect(crossPO.status).toBe(404);
    expect(crossPO.body.error.code).toBe('NOT_FOUND');

    // Cross-business supplier -> 404
    const crossSup = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerAAuth.cookieHeader)
      .send({
        supplierId: supB.id,
        items: [{ productId: prodA.id, quantity: 2, unitCost: '50.00' }],
      });
    expect(crossSup.status).toBe(404);
    expect(crossSup.body.error.code).toBe('NOT_FOUND');

    // Cross-business product -> 404
    const crossProd = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerAAuth.cookieHeader)
      .send({
        supplierId: supA.id,
        items: [{ productId: prodB.id, quantity: 2, unitCost: '50.00' }],
      });
    expect(crossProd.status).toBe(404);
    expect(crossProd.body.error.code).toBe('NOT_FOUND');
  });

  it('keeps damaged and extra units out of stock and lists each delivery with the person and note', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const other = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER', name: 'Sara Keeper' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const outsider = await createTestUser({ businessId: other.id, role: 'BUSINESS_ADMIN' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { name: 'Sugar 5kg' });
    const sup = await createTestSupplier(biz.id);
    const cookies = async (role: 'BUSINESS_ADMIN' | 'STOREKEEPER' | 'SALES_REP', businessId: string, userId: string) =>
      (await loginAs(role, { businessId, userId })).cookieHeader;
    const ownerCookie = await cookies('BUSINESS_ADMIN', biz.id, owner.id);
    const skCookie = await cookies('STOREKEEPER', biz.id, sk.id);

    const po = (
      await request(app)
        .post('/api/v1/purchase-orders')
        .set('Cookie', ownerCookie)
        .send({ supplierId: sup.id, items: [{ productId: prod.id, quantity: 10, unitCost: '10.00' }] })
    ).body;
    const itemId = po.items[0].id;
    await request(app).post(`/api/v1/purchase-orders/${po.id}/issue`).set('Cookie', ownerCookie);
    const receive = (key: string, body: object) =>
      request(app)
        .post(`/api/v1/purchase-orders/${po.id}/receive`)
        .set('Cookie', skCookie)
        .set('Idempotency-Key', key)
        .send(body);

    expect((await receive('d-0', { items: [{ itemId, quantity: 0 }] })).status).toBe(400);

    // Everything arrived broken: recorded, but the order stays issued and stock empty.
    const broken = await receive('d-1', {
      items: [{ itemId, quantity: 0, damagedQuantity: 2 }],
      note: 'Bags torn',
    });
    expect(broken.status).toBe(200);
    expect(broken.body.status).toBe('ISSUED');
    expect(await prisma.stockMovement.count({ where: { businessId: biz.id } })).toBe(0);

    const second = await receive('d-2', { items: [{ itemId, quantity: 7, extraQuantity: 1 }] });
    expect(second.body.status).toBe('PARTIALLY_RECEIVED');
    const level = await prisma.stockLevel.findFirstOrThrow({ where: { productId: prod.id } });
    expect(level.quantity).toBe(7);
    await assertMovementsEqualStock(biz.id, prod.id, depot.id);

    const path = `/api/v1/purchase-orders/${po.id}/deliveries`;
    const list = await request(app).get(path).set('Cookie', ownerCookie);
    expect(list.status).toBe(200);
    expect(list.body.items).toMatchObject([
      {
        receivedByName: 'Sara Keeper',
        note: 'Bags torn',
        items: [{ productName: 'Sugar 5kg', quantity: 0, damagedQuantity: 2, extraQuantity: 0 }],
      },
      {
        receivedByName: 'Sara Keeper',
        note: null,
        items: [{ productName: 'Sugar 5kg', quantity: 7, damagedQuantity: 0, extraQuantity: 1 }],
      },
    ]);

    const repCookie = await cookies('SALES_REP', biz.id, rep.id);
    const outsiderCookie = await cookies('BUSINESS_ADMIN', other.id, outsider.id);
    expect((await request(app).get(path).set('Cookie', repCookie)).status).toBe(403);
    expect((await request(app).get(path).set('Cookie', outsiderCookie)).status).toBe(404);

    // The stock movement names the person, and can be found by that name.
    const found = await request(app)
      .get('/api/v1/stock/movements?search=sara')
      .set('Cookie', ownerCookie);
    expect(found.body.items).toMatchObject([
      { userName: 'Sara Keeper', productName: 'Sugar 5kg', type: 'RECEIPT', quantity: 7 },
    ]);
    const none = await request(app)
      .get('/api/v1/stock/movements?search=nobody')
      .set('Cookie', ownerCookie);
    expect(none.body.total).toBe(0);
  });

  it('rolls back entire receive transaction when one item exceeds ordered quantity', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const p1 = await createTestProduct(biz.id, cat.id);
    const p2 = await createTestProduct(biz.id, cat.id);
    const sup = await createTestSupplier(biz.id);
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', { businessId: biz.id, userId: owner.id });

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

  it('B14 branch purchasing: owner-only PO manage, multi-branch locationId required, storekeeper scoped to own branch (404 read, 403 receive)', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const branchA = await createTestLocation(biz.id, { name: 'Branch A', type: 'DEPOT' });
    const branchB = await createTestLocation(biz.id, { name: 'Branch B', type: 'SHOWROOM' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const skA = await createTestUser({
      businessId: biz.id,
      email: 'sk-branch-a@po.et',
      role: 'STOREKEEPER',
    });
    await prisma.user.update({
      where: { id: skA.id },
      data: { locationId: branchA.id },
    });

    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);
    const sup = await createTestSupplier(biz.id);

    const ownerAuth = await loginAs('BUSINESS_ADMIN', { businessId: biz.id, userId: owner.id });
    const skAAuth = await loginAs('STOREKEEPER', { businessId: biz.id, userId: skA.id });

    // 1. Multi-branch business requires locationId on create
    const missingLoc = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({
        supplierId: sup.id,
        items: [{ productId: prod.id, quantity: 5, unitCost: '20.00' }],
      });
    expect(missingLoc.status).toBe(400);
    expect(missingLoc.body.error.code).toBe('VALIDATION_FAILED');

    // 2. STOREKEEPER cannot create, edit, issue, or cancel POs (403)
    const skCreate = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', skAAuth.cookieHeader)
      .send({
        supplierId: sup.id,
        locationId: branchA.id,
        items: [{ productId: prod.id, quantity: 5, unitCost: '20.00' }],
      });
    expect(skCreate.status).toBe(403);
    expect(skCreate.body.error.code).toBe('FORBIDDEN');

    // Owner creates and issues PO for Branch A and PO for Branch B
    const poARes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({
        supplierId: sup.id,
        locationId: branchA.id,
        items: [{ productId: prod.id, quantity: 5, unitCost: '20.00' }],
      });
    expect(poARes.status).toBe(201);
    expect(poARes.body.locationId).toBe(branchA.id);

    const poBRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({
        supplierId: sup.id,
        locationId: branchB.id,
        items: [{ productId: prod.id, quantity: 5, unitCost: '20.00' }],
      });
    expect(poBRes.status).toBe(201);
    expect(poBRes.body.locationId).toBe(branchB.id);

    await request(app)
      .post(`/api/v1/purchase-orders/${poARes.body.id}/issue`)
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(200);
    await request(app)
      .post(`/api/v1/purchase-orders/${poBRes.body.id}/issue`)
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(200);

    // Storekeeper cannot issue or cancel
    const skCancel = await request(app)
      .post(`/api/v1/purchase-orders/${poARes.body.id}/cancel`)
      .set('Cookie', skAAuth.cookieHeader);
    expect(skCancel.status).toBe(403);

    // 3. Storekeeper of Branch A sees only Branch A POs in list
    const skList = await request(app)
      .get('/api/v1/purchase-orders')
      .set('Cookie', skAAuth.cookieHeader);
    expect(skList.status).toBe(200);
    expect(skList.body.total).toBe(1);
    expect(skList.body.items[0].id).toBe(poARes.body.id);

    // 4. Storekeeper of Branch A gets 404 on GET for Branch B PO
    const skGetB = await request(app)
      .get(`/api/v1/purchase-orders/${poBRes.body.id}`)
      .set('Cookie', skAAuth.cookieHeader);
    expect(skGetB.status).toBe(404);
    expect(skGetB.body.error.code).toBe('NOT_FOUND');

    // 5. Storekeeper of Branch A gets 403 on receive for Branch B PO
    const skReceiveB = await request(app)
      .post(`/api/v1/purchase-orders/${poBRes.body.id}/receive`)
      .set('Cookie', skAAuth.cookieHeader)
      .set('Idempotency-Key', 'b14-wrong-branch')
      .send({
        items: [{ itemId: poBRes.body.items[0].id, quantity: 1 }],
      });
    expect(skReceiveB.status).toBe(403);
    expect(skReceiveB.body.error.code).toBe('FORBIDDEN');

    // 6. Receive with mismatched locationId -> 400 VALIDATION_FAILED
    const mismatchLoc = await request(app)
      .post(`/api/v1/purchase-orders/${poARes.body.id}/receive`)
      .set('Cookie', skAAuth.cookieHeader)
      .set('Idempotency-Key', 'b14-mismatch-loc')
      .send({
        locationId: branchB.id,
        items: [{ itemId: poARes.body.items[0].id, quantity: 2 }],
      });
    expect(mismatchLoc.status).toBe(400);
    expect(mismatchLoc.body.error.code).toBe('VALIDATION_FAILED');

    // 7. Storekeeper of Branch A receives Branch A PO -> stock increases at Branch A
    const skReceiveA = await request(app)
      .post(`/api/v1/purchase-orders/${poARes.body.id}/receive`)
      .set('Cookie', skAAuth.cookieHeader)
      .set('Idempotency-Key', 'b14-ok-branch-a')
      .send({
        items: [{ itemId: poARes.body.items[0].id, quantity: 2 }],
      });
    expect(skReceiveA.status).toBe(200);
    expect(skReceiveA.body.status).toBe('PARTIALLY_RECEIVED');
    await assertMovementsEqualStock(biz.id, prod.id, branchA.id);
  });

  it('treats cancelling an ISSUED PO as final and rejects receiving a CANCELLED PO with 409 PO_NOT_RECEIVABLE', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const depot = await createTestLocation(biz.id, { type: 'DEPOT' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { sku: 'PO-CANCEL-1' });
    const sup = await createTestSupplier(biz.id, { name: 'Cancel Supplier' });

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const createRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', cookieHeader)
      .send({
        supplierId: sup.id,
        locationId: depot.id,
        items: [{ productId: prod.id, quantity: 3, unitCost: '50.00' }],
      });
    expect(createRes.status).toBe(201);
    const poId = createRes.body.id;
    const itemId = createRes.body.items[0].id;

    await request(app)
      .post(`/api/v1/purchase-orders/${poId}/issue`)
      .set('Cookie', cookieHeader)
      .expect(200);

    const cancelRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/cancel`)
      .set('Cookie', cookieHeader);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.status).toBe('CANCELLED');

    const receiveRes = await request(app)
      .post(`/api/v1/purchase-orders/${poId}/receive`)
      .set('Cookie', cookieHeader)
      .set('Idempotency-Key', 'rcv-cancelled')
      .send({ locationId: depot.id, items: [{ itemId, quantity: 3 }] });
    expect(receiveRes.status).toBe(409);
    expect(receiveRes.body.error.code).toBe('PO_NOT_RECEIVABLE');

    const level = await prisma.stockLevel.findUnique({
      where: { productId_locationId: { productId: prod.id, locationId: depot.id } },
    });
    expect(level).toBeNull();
  });
});

