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
import { computeSuggestedQuantity } from './service';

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

  it('calculates suggestions with >= 28 days history, subtracts onHand and onOrder, persists dismissals, and approves DRAFT PO', async () => {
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
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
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
      .get('/api/v1/restock/suggestions')
      .set('Cookie', storeAuth.cookieHeader)
      .expect(200);
    await request(app)
      .post(`/api/v1/restock/suggestions/${prod.id}/dismiss`)
      .set('Cookie', storeAuth.cookieHeader)
      .send({ reason: 'Not allowed' })
      .expect(403);

    // Tenant isolation
    await request(app)
      .post(`/api/v1/restock/suggestions/${otherProd.id}/dismiss`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ reason: 'Cross tenant' })
      .expect(404);

    // Unauthenticated
    await request(app).get('/api/v1/restock/suggestions').expect(401);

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
    });

    // Approve creates DRAFT PO with calculated quantity 14
    const approveRes = await request(app)
      .post(`/api/v1/restock/suggestions/${prod.id}/approve`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ supplierId: supplier.id, locationId: loc.id })
      .expect(201);
    expect(approveRes.body.status).toBe('DRAFT');
    expect(approveRes.body.items[0].quantityOrdered).toBe(14);
    expect(approveRes.body.total).toBe('700.00');

    // Dismiss persists in DB and removes item from suggestions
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
  });
});
