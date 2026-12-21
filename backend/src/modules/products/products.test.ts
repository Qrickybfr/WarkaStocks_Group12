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

describe('products module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('creates categories and products, initializes zero stock levels for all locations, and supports search & lowStock', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const depot = await createTestLocation(biz.id, { name: 'Main Depot', type: 'DEPOT' });
    const showroom = await createTestLocation(biz.id, { name: 'Showroom', type: 'SHOWROOM' });
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const catRes = await request(app)
      .post('/api/v1/categories')
      .set('Cookie', cookieHeader)
      .send({ name: 'Phones' });
    expect(catRes.status).toBe(201);

    const prodRes = await request(app)
      .post('/api/v1/products')
      .set('Cookie', cookieHeader)
      .send({
        sku: 'MIDA-001',
        name: 'Samsung Galaxy A15',
        categoryId: catRes.body.id,
        unit: 'pcs',
        price: '12500.50',
        costPrice: '9800.00',
        reorderPoint: 5,
        leadTimeDays: 3,
      });

    expect(prodRes.status).toBe(201);
    expect(prodRes.body.leadTimeDays).toBe(3);
    expect(prodRes.body.isActive).toBe(true);
    expect(prodRes.body.price).toBe('12500.50');
    expect(prodRes.body.costPrice).toBe('9800.00');
    expect(prodRes.body.categoryName).toBe('Phones');
    expect(prodRes.body.totalQuantity).toBe(0);
    expect(prodRes.body.lowStock).toBe(true);
    expect(prodRes.body.stockByLocation).toHaveLength(2);
    expect(prodRes.body.stockByLocation.map((s: { locationId: string }) => s.locationId).sort()).toEqual(
      [depot.id, showroom.id].sort()
    );

    // Search via trigram & lowStock SQL filter
    const searchRes = await request(app)
      .get('/api/v1/products?search=Galaxy&lowStock=true')
      .set('Cookie', cookieHeader);

    expect(searchRes.status).toBe(200);
    expect(searchRes.body.total).toBe(1);
    expect(searchRes.body.items[0].sku).toBe('MIDA-001');

    // Update & deactivate
    const patchRes = await request(app)
      .patch(`/api/v1/products/${prodRes.body.id}`)
      .set('Cookie', cookieHeader)
      .send({ name: 'Samsung Galaxy A15 5G' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.name).toBe('Samsung Galaxy A15 5G');

    const deactRes = await request(app)
      .post(`/api/v1/products/${prodRes.body.id}/deactivate`)
      .set('Cookie', cookieHeader);
    expect(deactRes.status).toBe(200);
    expect(deactRes.body.isActive).toBe(false);

    // Default active=true hides deactivated product, active=all includes it
    const activeList = await request(app).get('/api/v1/products').set('Cookie', cookieHeader);
    expect(activeList.body.total).toBe(0);
    const allList = await request(app)
      .get('/api/v1/products?active=all')
      .set('Cookie', cookieHeader);
    expect(allList.body.total).toBe(1);
  });

  it('returns 409 DUPLICATE_SKU for duplicate SKU in same business', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const cat = await createTestCategory(biz.id, { name: 'Accessories' });
    await createTestProduct(biz.id, cat.id, { sku: 'DUP-100' });

    const { cookieHeader } = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: sk.id,
    });

    const res = await request(app)
      .post('/api/v1/products')
      .set('Cookie', cookieHeader)
      .send({
        sku: 'DUP-100',
        name: 'USB Cable',
        categoryId: cat.id,
        unit: 'pcs',
        price: '250.00',
        costPrice: '100.00',
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICATE_SKU');
  });

  it('returns 404 when updating or deactivating another business product', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const ownerA = await createTestUser({ businessId: bizA.id, role: 'BUSINESS_ADMIN' });
    const catB = await createTestCategory(bizB.id);
    const prodB = await createTestProduct(bizB.id, catB.id);

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: bizA.id,
      userId: ownerA.id,
    });

    const patchRes = await request(app)
      .patch(`/api/v1/products/${prodB.id}`)
      .set('Cookie', cookieHeader)
      .send({ name: 'Hacked' });
    expect(patchRes.status).toBe(404);
    expect(patchRes.body.error.code).toBe('NOT_FOUND');

    const deactRes = await request(app)
      .post(`/api/v1/products/${prodB.id}/deactivate`)
      .set('Cookie', cookieHeader);
    expect(deactRes.status).toBe(404);
    expect(deactRes.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 403 FORBIDDEN when SALES_REP tries to write products or categories', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const cat = await createTestCategory(biz.id);
    const { cookieHeader } = await loginAs('SALES_REP', {
      businessId: biz.id,
      userId: rep.id,
    });

    const prodRes = await request(app)
      .post('/api/v1/products')
      .set('Cookie', cookieHeader)
      .send({
        sku: 'REP-001',
        name: 'Blocked',
        categoryId: cat.id,
        unit: 'pcs',
        price: '100.00',
        costPrice: '50.00',
      });
    expect(prodRes.status).toBe(403);
    expect(prodRes.body.error.code).toBe('FORBIDDEN');

    const catRes = await request(app)
      .post('/api/v1/categories')
      .set('Cookie', cookieHeader)
      .send({ name: 'Blocked Cat' });
    expect(catRes.status).toBe(403);
    expect(catRes.body.error.code).toBe('FORBIDDEN');
  });

  it('supports openingStock with OPENING_IMPORT, normalized name check, active-only SKU reuse, and idempotent category creation', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const loc1 = await createTestLocation(biz.id, { name: 'Main', type: 'SHOWROOM' });
    const loc2 = await createTestLocation(biz.id, { name: 'Depot', type: 'DEPOT' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    await prisma.user.update({ where: { id: sk.id }, data: { locationId: loc1.id } });

    const ownerAuth = await loginAs('BUSINESS_ADMIN', { businessId: biz.id, userId: owner.id });
    const skAuth = await loginAs('STOREKEEPER', { businessId: biz.id, userId: sk.id });

    // Idempotent category creation (case-insensitive)
    const c1 = await request(app)
      .post('/api/v1/categories')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ name: 'Beverages' });
    const c2 = await request(app)
      .post('/api/v1/categories')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ name: 'beverages' });
    expect(c1.status).toBe(201);
    expect(c2.body.id).toBe(c1.body.id);

    // Product with openingStock & nullable categoryId
    const p1 = await request(app)
      .post('/api/v1/products')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({
        sku: 'BEV-001',
        name: 'Ethiopian  Coffee',
        categoryId: null,
        unit: 'bag',
        price: '450.00',
        costPrice: '300.00',
        openingStock: 25,
        openingLocationId: loc1.id,
      });
    expect(p1.status).toBe(201);
    expect(p1.body.totalQuantity).toBe(25);
    expect(p1.body.categoryId).toBeNull();

    const movement = await prisma.stockMovement.findFirst({
      where: { businessId: biz.id, productId: p1.body.id },
    });
    expect(movement?.type).toBe('OPENING_IMPORT');
    expect(movement?.amount).toBe(25);

    // Duplicate normalized name rejected
    const dupName = await request(app)
      .post('/api/v1/products')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({
        sku: 'BEV-002',
        name: '  ethiopian coffee ',
        unit: 'bag',
        price: '450.00',
        costPrice: '300.00',
      });
    expect(dupName.status).toBe(400);
    expect(dupName.body.error.code).toBe('VALIDATION_FAILED');

    // Storekeeper cannot add openingStock to a different branch
    const branchErr = await request(app)
      .post('/api/v1/products')
      .set('Cookie', skAuth.cookieHeader)
      .send({
        sku: 'BEV-003',
        name: 'Tea Pack',
        unit: 'box',
        price: '100.00',
        costPrice: '60.00',
        openingStock: 5,
        openingLocationId: loc2.id,
      });
    expect(branchErr.status).toBe(403);
    expect(branchErr.body.error.code).toBe('FORBIDDEN');

    // Deactivating product allows reusing its SKU
    await request(app)
      .post(`/api/v1/products/${p1.body.id}/deactivate`)
      .set('Cookie', ownerAuth.cookieHeader);

    const reuseSku = await request(app)
      .post('/api/v1/products')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({
        sku: 'bev-001',
        name: 'Ethiopian Coffee Roast',
        unit: 'bag',
        price: '500.00',
        costPrice: '320.00',
      });
    expect(reuseSku.status).toBe(201);
  });
});

