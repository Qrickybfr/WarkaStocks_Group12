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
        deliveryTimeDays: 3,
      });

    expect(prodRes.status).toBe(201);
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
    expect(deactRes.body.active).toBe(false);

    // Default active=true hides deactivated product
    const activeList = await request(app).get('/api/v1/products').set('Cookie', cookieHeader);
    expect(activeList.body.total).toBe(0);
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

  it('returns 401 UNAUTHENTICATED when calling products or categories without a session cookie', async () => {
    const prodRes = await request(app).get('/api/v1/products');
    expect(prodRes.status).toBe(401);
    expect(prodRes.body.error.code).toBe('UNAUTHENTICATED');

    const catRes = await request(app).get('/api/v1/categories');
    expect(catRes.status).toBe(401);
    expect(catRes.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 400 VALIDATION_FAILED on invalid product or category input', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const cat = await createTestCategory(biz.id);
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const badProdRes = await request(app)
      .post('/api/v1/products')
      .set('Cookie', cookieHeader)
      .send({
        sku: 'BAD-001',
        name: 'Invalid Price Product',
        categoryId: cat.id,
        unit: 'pcs',
        price: '-10.00',
        costPrice: 'not-a-number',
      });
    expect(badProdRes.status).toBe(400);
    expect(badProdRes.body.error.code).toBe('VALIDATION_FAILED');

    const badCatRes = await request(app)
      .post('/api/v1/categories')
      .set('Cookie', cookieHeader)
      .send({ name: '   ' });
    expect(badCatRes.status).toBe(400);
    expect(badCatRes.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('lists categories and supports categoryId filter and pagination on GET /api/v1/products', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const catA = await createTestCategory(biz.id, { name: 'Phones' });
    const catB = await createTestCategory(biz.id, { name: 'Chargers' });
    await createTestProduct(biz.id, catA.id, { sku: 'CAT-A1', name: 'Phone 1' });
    await createTestProduct(biz.id, catA.id, { sku: 'CAT-A2', name: 'Phone 2' });
    await createTestProduct(biz.id, catB.id, { sku: 'CAT-B1', name: 'Charger 1' });

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const catsRes = await request(app)
      .get('/api/v1/categories')
      .set('Cookie', cookieHeader);
    expect(catsRes.status).toBe(200);
    expect(catsRes.body.total).toBe(2);
    expect(catsRes.body.items.map((c: { name: string }) => c.name).sort()).toEqual([
      'Chargers',
      'Phones',
    ]);

    const filteredRes = await request(app)
      .get(`/api/v1/products?categoryId=${catA.id}`)
      .set('Cookie', cookieHeader);
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.total).toBe(2);
    expect(filteredRes.body.items.every((p: { categoryId: string }) => p.categoryId === catA.id)).toBe(true);

    const pagedRes = await request(app)
      .get('/api/v1/products?page=1&pageSize=2')
      .set('Cookie', cookieHeader);
    expect(pagedRes.status).toBe(200);
    expect(pagedRes.body.page).toBe(1);
    expect(pagedRes.body.pageSize).toBe(2);
    expect(pagedRes.body.total).toBe(3);
    expect(pagedRes.body.items).toHaveLength(2);
  });
});

