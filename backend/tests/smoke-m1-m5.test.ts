import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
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

import { app } from '../src/app';
import { pool, prisma } from '../src/shared/db';
import { createTestUser, truncateAllTables } from './helpers';

function extractCookiePair(setCookieHeader: string | string[] | undefined): string {
  const first = Array.isArray(setCookieHeader) ? (setCookieHeader[0] ?? '') : (setCookieHeader ?? '');
  return first.split(';')[0] ?? '';
}

function summarizeCookieFlags(setCookieHeader: string | string[] | undefined) {
  const first = Array.isArray(setCookieHeader) ? (setCookieHeader[0] ?? '') : (setCookieHeader ?? '');
  const parts = first.split(';').map((p) => p.trim());
  const name = parts[0]?.split('=')[0] ?? '';
  const flags = parts.slice(1).filter((p) => !p.toLowerCase().startsWith('expires='));
  return { name, flags };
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

describe('smoke M1-M5 end-to-end (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('runs the full M1-M5 lifecycle and saves sanitized api-samples.json', async () => {
    const samples: Record<string, unknown> = {};
    const record = (key: string, status: number, body: unknown, extra?: Record<string, unknown>) => {
      samples[key] = { status, body, ...(extra ?? {}) };
    };

    // 1. Register Business 1 (PENDING) -> owner cannot sign in yet
    // 1. Register Business 1 (PENDING) -> owner can log in and read /auth/me, but other routes return 403 BUSINESS_NOT_ACTIVE
    const reg1Res = await request(app).post('/api/v1/auth/register-business').send({
      businessName: 'Mida Mobile Demo',
      ownerName: 'Abebe Bikila',
      email: 'owner1@demo.invalid',
      firstName: 'Abebe',
      lastName: 'Bikila',
      workEmail: 'owner1@demo.invalid',
      countryCode: '+251',
      phoneNumber: '911000001',
      password: 'DemoPassword123!',
      corporateRole: 'Owner',
      nationalId: 'ET-0001',
      legalCompanyName: 'Mida Mobile Demo',
      registeredAddress: 'Bole Road 1',
      city: 'Addis Ababa',
      country: 'Ethiopia',
      tradeLicenseNumber: 'TL-0001',
      certifyAccuracy: true,
      agreePolicies: true,
      digitalSignature: 'Abebe Bikila',
    });
    expect(reg1Res.status).toBe(201);
    expect(reg1Res.body.business.status).toBe('PENDING');
    record('POST /api/v1/auth/register-business', reg1Res.status, reg1Res.body);

    const biz1Id = reg1Res.body.business.id as string;

    const pendingLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'owner1@demo.invalid',
      password: 'DemoPassword123!',
    });
    expect(pendingLoginRes.status).toBe(200);
    expect(pendingLoginRes.body.business.status).toBe('PENDING');
    const pendingCookie = pendingLoginRes.headers['set-cookie']?.[0] ?? '';
    const pendingProdRes = await request(app).get('/api/v1/products').set('Cookie', pendingCookie);
    expect(pendingProdRes.status).toBe(403);
    expect(pendingProdRes.body.error.code).toBe('BUSINESS_NOT_ACTIVE');
    record('GET /api/v1/products (403 PENDING)', pendingProdRes.status, pendingProdRes.body);

    // 2. Sign in as SUPER_ADMIN (from seed), list pending businesses, approve Business 1
    await createTestUser({
      businessId: null,
      email: 'superadmin@warka.invalid',
      password: 'DemoPassword123!',
      name: 'Warka Super Admin',
      role: 'SUPER_ADMIN',
    });

    const superLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'superadmin@warka.invalid',
      password: 'DemoPassword123!',
    });
    expect(superLoginRes.status).toBe(200);
    const superCookie = extractCookiePair(superLoginRes.headers['set-cookie']);

    const pendingListRes = await request(app)
      .get('/api/v1/admin/businesses?status=PENDING')
      .set('Cookie', superCookie);
    expect(pendingListRes.status).toBe(200);
    expect(pendingListRes.body.total).toBe(1);
    record('GET /api/v1/admin/businesses', pendingListRes.status, pendingListRes.body);

    const approve1Res = await request(app)
      .post(`/api/v1/admin/businesses/${biz1Id}/approve`)
      .set('Cookie', superCookie);
    expect(approve1Res.status).toBe(200);
    expect(approve1Res.body.status).toBe('ACTIVE');
    record('POST /api/v1/admin/businesses/:id/approve', approve1Res.status, approve1Res.body);

    // 3. Sign in as Business 1 owner, create category, 3 products, 2 locations
    const ownerLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'owner1@demo.invalid',
      password: 'DemoPassword123!',
    });
    expect(ownerLoginRes.status).toBe(200);
    const ownerCookie = extractCookiePair(ownerLoginRes.headers['set-cookie']);
    record('POST /api/v1/auth/login', ownerLoginRes.status, ownerLoginRes.body, {
      cookie: summarizeCookieFlags(ownerLoginRes.headers['set-cookie']),
    });

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', ownerCookie);
    expect(meRes.status).toBe(200);
    record('GET /api/v1/auth/me', meRes.status, meRes.body);

    const catRes = await request(app)
      .post('/api/v1/categories')
      .set('Cookie', ownerCookie)
      .send({ name: 'Smartphones' });
    expect(catRes.status).toBe(201);
    record('POST /api/v1/categories', catRes.status, catRes.body);

    const catListRes = await request(app).get('/api/v1/categories').set('Cookie', ownerCookie);
    expect(catListRes.status).toBe(200);
    record('GET /api/v1/categories', catListRes.status, catListRes.body);

    const products: Array<{ id: string; sku: string }> = [];
    for (let i = 1; i <= 3; i++) {
      const pRes = await request(app)
        .post('/api/v1/products')
        .set('Cookie', ownerCookie)
        .send({
          sku: `MIDA-00${i}`,
          name: `Phone Model ${i}`,
          categoryId: catRes.body.id,
          unit: 'pcs',
          price: `${10000 + i * 1000}.00`,
          costPrice: `${8000 + i * 500}.00`,
          reorderPoint: 5,
          deliveryTimeDays: 3,
        });
      expect(pRes.status).toBe(201);
      products.push(pRes.body);
      if (i === 1) {
        record('POST /api/v1/products', pRes.status, pRes.body);
      }
    }

    const depotRes = await request(app)
      .post('/api/v1/locations')
      .set('Cookie', ownerCookie)
      .send({ name: 'Bole Depot', type: 'DEPOT', address: 'Bole, Addis Ababa' });
    expect(depotRes.status).toBe(201);
    record('POST /api/v1/locations', depotRes.status, depotRes.body);

    const showroomRes = await request(app)
      .post('/api/v1/locations')
      .set('Cookie', ownerCookie)
      .send({ name: 'Piassa Showroom', type: 'SHOWROOM', address: 'Piassa, Addis Ababa' });
    expect(showroomRes.status).toBe(201);

    const locListRes = await request(app).get('/api/v1/locations').set('Cookie', ownerCookie);
    expect(locListRes.status).toBe(200);
    expect(locListRes.body.total).toBe(4);
    record('GET /api/v1/locations', locListRes.status, locListRes.body);

    // Every product must have 0 stock at every location
    const prodListRes = await request(app).get('/api/v1/products').set('Cookie', ownerCookie);
    expect(prodListRes.status).toBe(200);
    expect(prodListRes.body.total).toBe(3);
    for (const item of prodListRes.body.items) {
      expect(item.totalQuantity).toBe(0);
      expect(item.stockByLocation).toHaveLength(4);
      for (const sl of item.stockByLocation) {
        expect(sl.quantity).toBe(0);
      }
    }
    record('GET /api/v1/products', prodListRes.status, prodListRes.body);

    // 4. Create STOREKEEPER and SALES_REP, sign in as each
    const skCreateRes = await request(app)
      .post('/api/v1/users')
      .set('Cookie', ownerCookie)
      .send({
        name: 'Dawit Storekeeper',
        email: 'store1@demo.invalid',
        role: 'STOREKEEPER',
      });
    expect(skCreateRes.status).toBe(201);
    record('POST /api/v1/users', skCreateRes.status, {
      ...skCreateRes.body,
      temporaryPassword: '[REDACTED]',
    });

    const repCreateRes = await request(app)
      .post('/api/v1/users')
      .set('Cookie', ownerCookie)
      .send({
        name: 'Sara SalesRep',
        email: 'sales1@demo.invalid',
        role: 'SALES_REP',
      });
    expect(repCreateRes.status).toBe(201);

    const usersListRes = await request(app).get('/api/v1/users').set('Cookie', ownerCookie);
    expect(usersListRes.status).toBe(200);
    expect(usersListRes.body.total).toBe(3);
    record('GET /api/v1/users', usersListRes.status, usersListRes.body);

    await request(app).post('/api/v1/auth/change-temp-password').send({
      email: 'store1@demo.invalid',
      currentTempPassword: skCreateRes.body.temporaryPassword,
      newPassword: 'DemoPassword123!',
    });
    await request(app).post('/api/v1/auth/change-temp-password').send({
      email: 'sales1@demo.invalid',
      currentTempPassword: repCreateRes.body.temporaryPassword,
      newPassword: 'DemoPassword123!',
    });

    const skLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'store1@demo.invalid',
      password: 'DemoPassword123!',
    });
    expect(skLoginRes.status).toBe(200);
    const skCookie = extractCookiePair(skLoginRes.headers['set-cookie']);

    const repLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'sales1@demo.invalid',
      password: 'DemoPassword123!',
    });
    expect(repLoginRes.status).toBe(200);
    const repCookie = extractCookiePair(repLoginRes.headers['set-cookie']);

    // 5. Storekeeper: adjust stock, transfer stock, verify movement sum == stock, over-transfer -> 409
    const targetProductId = products[0].id;
    const depotId = depotRes.body.id as string;
    const showroomId = showroomRes.body.id as string;

    const adjRes = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', skCookie)
      .set('Idempotency-Key', 'smoke-adj-1')
      .send({
        productId: targetProductId,
        locationId: depotId,
        type: 'COUNT',
        quantity: 10,
        reason: 'Initial opening stock',
      });
    expect(adjRes.status).toBe(200);
    expect(adjRes.body.quantity).toBe(10);
    record('POST /api/v1/stock/adjust', adjRes.status, adjRes.body);
    await assertMovementsEqualStock(biz1Id, targetProductId, depotId);

    const txRes = await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', skCookie)
      .set('Idempotency-Key', 'smoke-tx-1')
      .send({
        productId: targetProductId,
        fromLocationId: depotId,
        toLocationId: showroomId,
        quantity: 4,
        reason: 'Replenish showroom',
      });
    expect(txRes.status).toBe(200);
    expect(txRes.body.fromQuantity).toBe(6);
    expect(txRes.body.toQuantity).toBe(4);
    record('POST /api/v1/stock/transfer', txRes.status, txRes.body);
    await assertMovementsEqualStock(biz1Id, targetProductId, depotId);
    await assertMovementsEqualStock(biz1Id, targetProductId, showroomId);

    const overTxRes = await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', skCookie)
      .set('Idempotency-Key', 'smoke-tx-over')
      .send({
        productId: targetProductId,
        fromLocationId: depotId,
        toLocationId: showroomId,
        quantity: 7,
        reason: 'Replenish showroom',
      });
    expect(overTxRes.status).toBe(409);
    expect(overTxRes.body.error.code).toBe('INSUFFICIENT_STOCK');
    record('POST /api/v1/stock/transfer (409 INSUFFICIENT_STOCK)', overTxRes.status, overTxRes.body);

    const stockListRes = await request(app).get('/api/v1/stock').set('Cookie', skCookie);
    expect(stockListRes.status).toBe(200);
    record('GET /api/v1/stock', stockListRes.status, stockListRes.body);

    const movementsRes = await request(app).get('/api/v1/stock/movements').set('Cookie', skCookie);
    expect(movementsRes.status).toBe(200);
    record('GET /api/v1/stock/movements', movementsRes.status, movementsRes.body);

    // 6. Sales rep: reading stock works, reading movements -> 403, writing products -> 403
    const repStockRes = await request(app).get('/api/v1/stock').set('Cookie', repCookie);
    expect(repStockRes.status).toBe(200);

    const repMovRes = await request(app).get('/api/v1/stock/movements').set('Cookie', repCookie);
    expect(repMovRes.status).toBe(403);
    expect(repMovRes.body.error.code).toBe('FORBIDDEN');
    record('GET /api/v1/stock/movements (403 FORBIDDEN)', repMovRes.status, repMovRes.body);

    const repProdWriteRes = await request(app)
      .post('/api/v1/products')
      .set('Cookie', repCookie)
      .send({
        sku: 'REP-BLOCKED',
        name: 'Blocked Product',
        categoryId: catRes.body.id,
        unit: 'pcs',
        price: '100.00',
        costPrice: '50.00',
      });
    expect(repProdWriteRes.status).toBe(403);
    expect(repProdWriteRes.body.error.code).toBe('FORBIDDEN');

    // 7. Register Business 2, approve it, verify 404 on Business 1's products, locations, and users
    const reg2Res = await request(app).post('/api/v1/auth/register-business').send({
      businessName: 'Second Shop Demo',
      ownerName: 'Kebede Tadesse',
      email: 'owner2@demo.invalid',
      firstName: 'Kebede',
      lastName: 'Tadesse',
      workEmail: 'owner2@demo.invalid',
      countryCode: '+251',
      phoneNumber: '911000002',
      password: 'DemoPassword123!',
      corporateRole: 'Owner',
      nationalId: 'ET-0002',
      legalCompanyName: 'Second Shop Demo',
      registeredAddress: 'Piassa 2',
      city: 'Addis Ababa',
      country: 'Ethiopia',
      certifyAccuracy: true,
      agreePolicies: true,
      digitalSignature: 'Kebede Tadesse',
    });
    expect(reg2Res.status).toBe(201);

    const approve2Res = await request(app)
      .post(`/api/v1/admin/businesses/${reg2Res.body.business.id}/approve`)
      .set('Cookie', superCookie);
    expect(approve2Res.status).toBe(200);

    const owner2Login = await request(app).post('/api/v1/auth/login').send({
      email: 'owner2@demo.invalid',
      password: 'DemoPassword123!',
    });
    expect(owner2Login.status).toBe(200);
    const owner2Cookie = extractCookiePair(owner2Login.headers['set-cookie']);

    const crossProdRes = await request(app)
      .patch(`/api/v1/products/${targetProductId}`)
      .set('Cookie', owner2Cookie)
      .send({ name: 'Cross Tenant' });
    expect(crossProdRes.status).toBe(404);
    expect(crossProdRes.body.error.code).toBe('NOT_FOUND');
    record('PATCH /api/v1/products/:id (404 NOT_FOUND)', crossProdRes.status, crossProdRes.body);

    const crossLocRes = await request(app)
      .get(`/api/v1/stock?locationId=${depotId}`)
      .set('Cookie', owner2Cookie);
    expect(crossLocRes.status).toBe(404);
    expect(crossLocRes.body.error.code).toBe('NOT_FOUND');

    const crossUserRes = await request(app)
      .patch(`/api/v1/users/${skCreateRes.body.id}`)
      .set('Cookie', owner2Cookie)
      .send({ role: 'SALES_REP' });
    expect(crossUserRes.status).toBe(404);
    expect(crossUserRes.body.error.code).toBe('NOT_FOUND');

    // 8. Suspend Business 1 -> owner's next request rejected -> reactivate -> owner works again
    const suspendRes = await request(app)
      .post(`/api/v1/admin/businesses/${biz1Id}/suspend`)
      .set('Cookie', superCookie);
    expect(suspendRes.status).toBe(200);

    const suspendedOwnerRes = await request(app).get('/api/v1/products').set('Cookie', ownerCookie);
    expect(suspendedOwnerRes.status).toBe(403);
    expect(suspendedOwnerRes.body.error.code).toBe('BUSINESS_NOT_ACTIVE');

    const reactivateRes = await request(app)
      .post(`/api/v1/admin/businesses/${biz1Id}/reactivate`)
      .set('Cookie', superCookie);
    expect(reactivateRes.status).toBe(200);

    const reactivatedOwnerRes = await request(app).get('/api/v1/products').set('Cookie', ownerCookie);
    expect(reactivatedOwnerRes.status).toBe(200);

    // 9. Deactivate storekeeper -> cannot sign in or use API
    const deactSkRes = await request(app)
      .post(`/api/v1/users/${skCreateRes.body.user.id}/deactivate`)
      .set('Cookie', ownerCookie);
    expect(deactSkRes.status).toBe(200);
    expect(deactSkRes.body.isActive).toBe(false);

    const skApiAfterDeact = await request(app).get('/api/v1/stock').set('Cookie', skCookie);
    expect(skApiAfterDeact.status).toBe(401);
    expect(skApiAfterDeact.body.error.code).toBe('UNAUTHENTICATED');

    const skLoginAfterDeact = await request(app).post('/api/v1/auth/login').send({
      email: 'store1@demo.invalid',
      password: 'DemoPassword123!',
    });
    expect(skLoginAfterDeact.status).toBe(403);
    expect(skLoginAfterDeact.body.error.code).toBe('FORBIDDEN');

    // 10. Phase 1-4 smoke flow: switch-role, settings, supplier, PO for branch, receive, order, dashboard & 3 reports
    const targetBranchId = locListRes.body.items[0].id as string;
    const targetProdId = products[0].id;

    // Owner switches to STOREKEEPER and back to BUSINESS_ADMIN
    const switchToSkRes = await request(app)
      .post('/api/v1/auth/switch-role')
      .set('Cookie', ownerCookie)
      .send({ role: 'STOREKEEPER' });
    expect(switchToSkRes.status).toBe(200);
    expect(switchToSkRes.body.role).toBe('STOREKEEPER');
    record('POST /api/v1/auth/switch-role (to STOREKEEPER)', switchToSkRes.status, switchToSkRes.body);
    const ownerAsSkCookie = extractCookiePair(switchToSkRes.headers['set-cookie']);

    const switchBackRes = await request(app)
      .post('/api/v1/auth/switch-role')
      .set('Cookie', ownerAsSkCookie)
      .send({ role: 'BUSINESS_ADMIN' });
    expect(switchBackRes.status).toBe(200);
    expect(switchBackRes.body.role).toBe('BUSINESS_ADMIN');
    const refreshedOwnerCookie = extractCookiePair(switchBackRes.headers['set-cookie']);

    // Settings GET & PATCH
    const settingsGetRes = await request(app)
      .get('/api/v1/settings/inventory')
      .set('Cookie', refreshedOwnerCookie);
    expect(settingsGetRes.status).toBe(200);
    record('GET /api/v1/settings/inventory', settingsGetRes.status, settingsGetRes.body);

    // Supplier + PO for branch -> issue -> receive
    const supCreateRes = await request(app)
      .post('/api/v1/suppliers')
      .set('Cookie', refreshedOwnerCookie)
      .send({
        name: 'Smoke Supplier',
        phone: '+251911223344',
        deliveryTimeDays: 3,
      });
    expect(supCreateRes.status).toBe(201);
    record('POST /api/v1/suppliers', supCreateRes.status, supCreateRes.body);

    const poCreateRes = await request(app)
      .post('/api/v1/purchase-orders')
      .set('Cookie', refreshedOwnerCookie)
      .send({
        supplierId: supCreateRes.body.id,
        locationId: targetBranchId,
        items: [{ productId: targetProdId, quantity: 10, unitCost: '50.00' }],
      });
    expect(poCreateRes.status).toBe(201);
    record('POST /api/v1/purchase-orders', poCreateRes.status, poCreateRes.body);

    const poIssueRes = await request(app)
      .post(`/api/v1/purchase-orders/${poCreateRes.body.id}/issue`)
      .set('Cookie', refreshedOwnerCookie);
    expect(poIssueRes.status).toBe(200);

    const poReceiveRes = await request(app)
      .post(`/api/v1/purchase-orders/${poCreateRes.body.id}/receive`)
      .set('Cookie', refreshedOwnerCookie)
      .set('Idempotency-Key', 'smoke-po-receive-1')
      .send({
        items: [{ itemId: poCreateRes.body.items[0].id, quantity: 10 }],
      });
    expect(poReceiveRes.status).toBe(200);
    record('POST /api/v1/purchase-orders/:id/receive', poReceiveRes.status, poReceiveRes.body);

    // Create order & complete it
    const orderCreateRes = await request(app)
      .post('/api/v1/orders')
      .set('Cookie', refreshedOwnerCookie)
      .set('Idempotency-Key', 'smoke-order-1')
      .send({
        locationId: targetBranchId,
        items: [{ productId: targetProdId, quantity: 2 }],
      });
    expect(orderCreateRes.status).toBe(201);
    record('POST /api/v1/orders', orderCreateRes.status, orderCreateRes.body);

    const orderCompleteRes = await request(app)
      .post(`/api/v1/orders/${orderCreateRes.body.id}/complete`)
      .set('Cookie', refreshedOwnerCookie);
    expect(orderCompleteRes.status).toBe(200);

    // Dashboard & all 3 report endpoints
    const dashRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Cookie', refreshedOwnerCookie);
    expect(dashRes.status).toBe(200);
    record('GET /api/v1/dashboard/summary', dashRes.status, dashRes.body);

    const salesRepRes = await request(app)
      .get('/api/v1/reports/sales')
      .set('Cookie', refreshedOwnerCookie);
    expect(salesRepRes.status).toBe(200);
    record('GET /api/v1/reports/sales', salesRepRes.status, salesRepRes.body);

    const stockRepRes = await request(app)
      .get('/api/v1/reports/stock')
      .set('Cookie', refreshedOwnerCookie);
    expect(stockRepRes.status).toBe(200);
    record('GET /api/v1/reports/stock', stockRepRes.status, stockRepRes.body);

    const bizRepRes = await request(app)
      .get('/api/v1/reports/business')
      .query({ days: 30 })
      .set('Cookie', refreshedOwnerCookie);
    expect(bizRepRes.status).toBe(200);
    record('GET /api/v1/reports/business', bizRepRes.status, bizRepRes.body);

    // Save sanitized samples to backend/docs/api-samples.json
    const samplesPath = resolve(process.cwd(), 'docs/api-samples.json');
    writeFileSync(samplesPath, JSON.stringify(samples, null, 2) + '\n', 'utf8');
  }, 20_000);
});

