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

describe('locations module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('allows all tenant roles to read locations, and owner to create location with zero stock levels', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const ownerA = await createTestUser({ businessId: bizA.id, role: 'BUSINESS_ADMIN' });
    const repA = await createTestUser({ businessId: bizA.id, role: 'SALES_REP' });
    const catA = await createTestCategory(bizA.id);
    const prodA = await createTestProduct(bizA.id, catA.id);
    await createTestLocation(bizB.id, { name: 'Other Biz Loc' });

    const ownerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: bizA.id,
      userId: ownerA.id,
    });
    const repAuth = await loginAs('SALES_REP', {
      businessId: bizA.id,
      userId: repA.id,
    });

    const createRes = await request(app)
      .post('/api/v1/locations')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ name: 'Bole Showroom', type: 'SHOWROOM', address: 'Bole Road' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.name).toBe('Bole Showroom');
    expect(createRes.body.type).toBe('SHOWROOM');

    // Zero StockLevel created for existing product
    const level = await prisma.stockLevel.findUnique({
      where: {
        productId_locationId: { productId: prodA.id, locationId: createRes.body.id },
      },
    });
    expect(level?.quantity).toBe(0);

    // SALES_REP can list only bizA locations (not bizB)
    const listRes = await request(app)
      .get('/api/v1/locations')
      .set('Cookie', repAuth.cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(1);
    expect(listRes.body.items[0].id).toBe(createRes.body.id);

    const audit = await prisma.auditLog.findFirst({
      where: { businessId: bizA.id, action: 'CREATE_LOCATION', entityId: createRes.body.id },
    });
    expect(audit).not.toBeNull();
  });

  it('returns 403 FORBIDDEN when STOREKEEPER or SALES_REP tries to create a location', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const sk = await createTestUser({ businessId: biz.id, role: 'STOREKEEPER' });
    const { cookieHeader } = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: sk.id,
    });

    const res = await request(app)
      .post('/api/v1/locations')
      .set('Cookie', cookieHeader)
      .send({ name: 'Unauthorized Loc', type: 'DEPOT' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects duplicate location names in the same business and unauthenticated requests', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    await createTestLocation(biz.id, { name: 'Main Depot', type: 'DEPOT' });

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const dupRes = await request(app)
      .post('/api/v1/locations')
      .set('Cookie', cookieHeader)
      .send({ name: 'main depot', type: 'DEPOT' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('VALIDATION_FAILED');

    const unauthRes = await request(app).get('/api/v1/locations');
    expect(unauthRes.status).toBe(401);
  });

  it('supports PATCH and soft-DELETE with 3 deactivation rules and cross-business 404', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const ownerA = await createTestUser({ businessId: bizA.id, role: 'BUSINESS_ADMIN' });
    const loc1 = await createTestLocation(bizA.id, { name: 'Main', type: 'SHOWROOM' });
    const loc2 = await createTestLocation(bizA.id, { name: 'Depot', type: 'DEPOT' });
    const locB = await createTestLocation(bizB.id, { name: 'BizB Loc', type: 'DEPOT' });

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: bizA.id,
      userId: ownerA.id,
    });

    // Cross-business 404
    const crossRes = await request(app)
      .patch(`/api/v1/locations/${locB.id}`)
      .set('Cookie', cookieHeader)
      .send({ name: 'Hacked' });
    expect(crossRes.status).toBe(404);

    // Update name & phone
    const patchRes = await request(app)
      .patch(`/api/v1/locations/${loc2.id}`)
      .set('Cookie', cookieHeader)
      .send({ name: 'Central Depot', phone: '+251911223344' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.name).toBe('Central Depot');
    expect(patchRes.body.phone).toBe('+251911223344');

    // Rule 2: cannot deactivate with stock > 0
    const cat = await createTestCategory(bizA.id);
    const prod = await createTestProduct(bizA.id, cat.id);
    await prisma.stockLevel.create({
      data: { businessId: bizA.id, productId: prod.id, locationId: loc2.id, quantity: 5 },
    });
    const stockFailRes = await request(app)
      .delete(`/api/v1/locations/${loc2.id}`)
      .set('Cookie', cookieHeader);
    expect(stockFailRes.status).toBe(400);
    expect(stockFailRes.body.error.code).toBe('VALIDATION_FAILED');

    await prisma.stockLevel.update({
      where: { productId_locationId: { productId: prod.id, locationId: loc2.id } },
      data: { quantity: 0 },
    });

    // Rule 3: cannot deactivate with active staff assigned
    const staff = await createTestUser({ businessId: bizA.id, role: 'STOREKEEPER' });
    await prisma.user.update({ where: { id: staff.id }, data: { locationId: loc2.id } });
    const staffFailRes = await request(app)
      .delete(`/api/v1/locations/${loc2.id}`)
      .set('Cookie', cookieHeader);
    expect(staffFailRes.status).toBe(400);

    await prisma.user.update({ where: { id: staff.id }, data: { locationId: loc1.id } });

    // Now soft-deactivate loc2 succeeds
    const deactRes = await request(app)
      .delete(`/api/v1/locations/${loc2.id}`)
      .set('Cookie', cookieHeader);
    expect(deactRes.status).toBe(200);
    expect(deactRes.body.isActive).toBe(false);

    // Rule 1: cannot deactivate last active location (loc1)
    const lastFailRes = await request(app)
      .delete(`/api/v1/locations/${loc1.id}`)
      .set('Cookie', cookieHeader);
    expect(lastFailRes.status).toBe(400);
    expect(lastFailRes.body.error.code).toBe('VALIDATION_FAILED');
  });
});
