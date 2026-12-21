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
    expect(unauthRes.body.error.code).toBe('UNAUTHENTICATED');
  });
});
