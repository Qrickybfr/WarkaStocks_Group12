import { POStatus } from '@prisma/client';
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
import { prisma } from '../../shared/db';
import { loginAs } from '../../../tests/helpers/auth';
import {
  createTestBusiness,
  createTestCategory,
  createTestLocation,
  createTestProduct,
  createTestSupplier,
  createTestUser,
  truncateAllTables,
} from '../../../tests/helpers/factories';
import { computeSuggestedQuantity } from './forecast';

describe('restock module', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  it('computes Q = max(0, avgDailySales * (leadTime + reviewPeriod) - onHand - onOrder)', () => {
    expect(
      computeSuggestedQuantity({
        avgDailySales: 2,
        leadTimeDays: 5,
        reviewPeriodDays: 7,
        onHand: 4,
        onOrder: 6,
      })
    ).toBe(14); // 2 * 12 - 4 - 6 = 14

    expect(
      computeSuggestedQuantity({
        avgDailySales: 1,
        leadTimeDays: 3,
        reviewPeriodDays: 7,
        onHand: 8,
        onOrder: 5,
      })
    ).toBe(0); // max(0, 10 - 13) = 0
  });

  it('returns insufficientHistory=true when less than 28 days of sales history exists', async () => {
    const biz = await createTestBusiness();
    const loc = await createTestLocation(biz.id);
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id, { reorderPoint: 10 });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    await prisma.stockLevel.create({
      data: { businessId: biz.id, productId: prod.id, locationId: loc.id, quantity: 3 },
    });

    const recentDate = new Date(Date.now() - 10 * 86_400_000);
    await prisma.salesOrder.create({
      data: {
        businessId: biz.id,
        orderNumber: 'SO-0001',
        total: '100.00',
        status: 'COMPLETED',
        createdBy: owner.id,
        createdAt: recentDate,
        items: {
          create: {
            businessId: biz.id,
            productId: prod.id,
            quantity: 5,
            unitPrice: '20.00',
            lineTotal: '100.00',
          },
        },
      },
    });

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const res = await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', cookieHeader)
      .expect(200);
    expect(res.body.insufficientHistory).toBe(true);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].insufficientHistory).toBe(true);
    expect(res.body.items[0].reason).toMatch(/insufficient history/i);
  });

  it('calculates suggestions, lists/restores dismissals, and prevents duplicate draft POs on repeat & concurrent approvals', async () => {
    const biz = await createTestBusiness();
    const otherBiz = await createTestBusiness();
    const loc = await createTestLocation(biz.id);
    const cat = await createTestCategory(biz.id);
    const otherCat = await createTestCategory(otherBiz.id);
    const supplier = await createTestSupplier(biz.id, { deliveryTimeDays: 5 });
    const prod = await createTestProduct(biz.id, cat.id, {
      sku: 'RST-1',
      name: 'Fast Mover',
      reorderPoint: 10,
      deliveryTimeDays: 5,
      costPrice: '50.00',
    });
    const otherProd = await createTestProduct(otherBiz.id, otherCat.id, { sku: 'OTH-1' });
    const owner = await createTestUser({
      businessId: biz.id,
      role: 'BUSINESS_ADMIN',
      name: 'Owner One',
    });
    const otherOwner = await createTestUser({
      businessId: otherBiz.id,
      role: 'BUSINESS_ADMIN',
      name: 'Owner Two',
    });
    const storekeeper = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const salesRep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });

    await prisma.stockLevel.create({
      data: { businessId: biz.id, productId: prod.id, locationId: loc.id, quantity: 4 },
    });

    // 40 days of history, 80 units sold => avgDailySales = 2.0/day
    const fortyDaysAgo = new Date(Date.now() - 40 * 86_400_000);
    await prisma.salesOrder.create({
      data: {
        businessId: biz.id,
        orderNumber: 'SO-0001',
        total: '8000.00',
        status: 'COMPLETED',
        createdBy: salesRep.id,
        createdAt: fortyDaysAgo,
        items: {
          create: {
            businessId: biz.id,
            productId: prod.id,
            quantity: 80,
            unitPrice: '100.00',
            lineTotal: '8000.00',
          },
        },
      },
    });

    // 6 units currently on order (ISSUED PO)
    await prisma.purchaseOrder.create({
      data: {
        businessId: biz.id,
        poNumber: 'PO-0001',
        supplierId: supplier.id,
        locationId: loc.id,
        status: POStatus.ISSUED,
        items: {
          create: {
            businessId: biz.id,
            productId: prod.id,
            quantityOrdered: 10,
            quantityReceived: 4,
            unitCost: '50.00',
          },
        },
      },
    });

    const ownerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const otherOwnerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: otherBiz.id,
      userId: otherOwner.id,
    });
    const storeAuth = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: storekeeper.id,
    });
    const salesAuth = await loginAs('SALES_REP', {
      businessId: biz.id,
      userId: salesRep.id,
    });

    // RBAC
    await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', salesAuth.cookieHeader)
      .expect(403);
    await request(app)
      .get('/api/v1/restock/dismissals')
      .set('Cookie', salesAuth.cookieHeader)
      .expect(403);
    await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', storeAuth.cookieHeader)
      .expect(200);
    await request(app)
      .get('/api/v1/restock/dismissals')
      .set('Cookie', storeAuth.cookieHeader)
      .expect(200);
    await request(app)
      .post(`/api/v1/restock/suggestions/${prod.id}/dismiss`)
      .set('Cookie', storeAuth.cookieHeader)
      .send({ reason: 'Not allowed' })
      .expect(403);
    await request(app)
      .delete(`/api/v1/restock/suggestions/${prod.id}/dismiss`)
      .set('Cookie', storeAuth.cookieHeader)
      .expect(403);

    // Tenant isolation
    await request(app)
      .post(`/api/v1/restock/suggestions/${otherProd.id}/dismiss`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ reason: 'Cross tenant' })
      .expect(404);

    // Unauthenticated
    await request(app).get('/api/v1/restock/suggestions').expect(401);
    await request(app).get('/api/v1/restock/dismissals').expect(401);

    // Formula verification: 2.0 * (5 + 7) - 4 - 6 = 14
    const res = await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(200);
    expect(res.body.insufficientHistory).toBe(false);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      productId: prod.id,
      onHand: 4,
      onOrder: 6,
      leadTimeDays: 5,
      reviewPeriodDays: 7,
      avgDailySales: 2,
      suggestedQty: 14,
      insufficientHistory: false,
      existingDraftPo: null,
    });

    // Concurrent double-click approval creates strictly ONE draft PO
    const [approveA, approveB] = await Promise.all([
      request(app)
        .post(`/api/v1/restock/suggestions/${prod.id}/approve`)
        .set('Cookie', ownerAuth.cookieHeader)
        .send({ supplierId: supplier.id, locationId: loc.id }),
      request(app)
        .post(`/api/v1/restock/suggestions/${prod.id}/approve`)
        .set('Cookie', ownerAuth.cookieHeader)
        .send({ supplierId: supplier.id, locationId: loc.id }),
    ]);

    const statuses = [approveA.status, approveB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const createdRes = approveA.status === 201 ? approveA : approveB;
    const conflictRes = approveA.status === 409 ? approveA : approveB;

    expect(createdRes.body.status).toBe('DRAFT');
    expect(createdRes.body.items[0].quantityOrdered).toBe(14);
    expect(createdRes.body.total).toBe('700.00');
    expect(conflictRes.body.error.code).toBe('DRAFT_PO_EXISTS');
    expect(conflictRes.body.error.message).toContain(createdRes.body.poNumber);

    const draftCount = await prisma.purchaseOrder.count({
      where: {
        businessId: biz.id,
        status: POStatus.DRAFT,
        items: { some: { productId: prod.id } },
      },
    });
    expect(draftCount).toBe(1);

    // Repeat approval also fails with 409 DRAFT_PO_EXISTS
    const repeatRes = await request(app)
      .post(`/api/v1/restock/suggestions/${prod.id}/approve`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ supplierId: supplier.id, locationId: loc.id })
      .expect(409);
    expect(repeatRes.body.error.code).toBe('DRAFT_PO_EXISTS');

    // Suggestions response exposes existingDraftPo
    const afterApprove = await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(200);
    expect(afterApprove.body.items[0].existingDraftPo).toEqual({
      id: createdRes.body.id,
      poNumber: createdRes.body.poNumber,
      poNo: createdRes.body.poNumber,
    });

    // Dismiss persists in DB and appears in GET /dismissals
    await request(app)
      .post(`/api/v1/restock/suggestions/${prod.id}/dismiss`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ reason: 'Ordered by phone' })
      .expect(200);

    const afterDismiss = await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(200);
    expect(afterDismiss.body.items).toHaveLength(0);
    expect(afterDismiss.body.dismissedCount).toBe(1);

    const dismissalsRes = await request(app)
      .get('/api/v1/restock/dismissals')
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(200);
    expect(dismissalsRes.body.items).toHaveLength(1);
    expect(dismissalsRes.body.items[0]).toMatchObject({
      productId: prod.id,
      sku: 'RST-1',
      productName: 'Fast Mover',
      reason: 'Ordered by phone',
      dismissedByName: 'Owner One',
    });

    // Other tenant cannot restore this dismissal
    await request(app)
      .delete(`/api/v1/restock/suggestions/${prod.id}/dismiss`)
      .set('Cookie', otherOwnerAuth.cookieHeader)
      .expect(404);

    // Restore brings the suggestion back to open list
    const restoreRes = await request(app)
      .delete(`/api/v1/restock/suggestions/${prod.id}/dismiss`)
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(200);
    expect(restoreRes.body).toEqual({ productId: prod.id, restored: true });

    const afterRestore = await request(app)
      .get('/api/v1/restock/suggestions')
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(200);
    expect(afterRestore.body.items).toHaveLength(1);
    expect(afterRestore.body.dismissedCount).toBe(0);

    // Restoring again returns 404
    await request(app)
      .delete(`/api/v1/restock/suggestions/${prod.id}/dismiss`)
      .set('Cookie', ownerAuth.cookieHeader)
      .expect(404);
  });
});
