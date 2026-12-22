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
  createTestSupplier,
  createTestUser,
  loginAs,
  truncateAllTables,
} from '../../../tests/helpers';
import { app } from '../../app';
import { pool, prisma } from '../../shared/db';

describe('suppliers module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('creates, lists, gets, and updates suppliers with deliveryTimeDays, email, and address', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const createRes = await request(app)
      .post('/api/v1/suppliers')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Ethio Telecom Wholesale',
        phone: '+251911555555',
        email: 'supply@ethiotelecom.et',
        address: 'Churchill Ave, Addis Ababa',
        deliveryTimeDays: 5,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.deliveryTimeDays).toBe(5);
    expect(createRes.body.email).toBe('supply@ethiotelecom.et');
    expect(createRes.body.address).toBe('Churchill Ave, Addis Ababa');

    await createTestSupplier(biz.id, { name: 'Other Supplier' });

    const listRes = await request(app)
      .get('/api/v1/suppliers?q=Telecom')
      .set('Cookie', cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(1);

    const getRes = await request(app)
      .get(`/api/v1/suppliers/${createRes.body.id}`)
      .set('Cookie', cookieHeader);
    expect(getRes.status).toBe(200);

    const patchRes = await request(app)
      .patch(`/api/v1/suppliers/${createRes.body.id}`)
      .set('Cookie', cookieHeader)
      .send({ deliveryTimeDays: 7, address: 'Bole Medhanialem' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.deliveryTimeDays).toBe(7);
    expect(patchRes.body.address).toBe('Bole Medhanialem');

    const logs = await prisma.auditLog.findMany({
      where: { businessId: biz.id, entity: 'Supplier', entityId: createRes.body.id },
    });
    expect(logs.map((l) => l.action).sort()).toEqual(['CREATE_SUPPLIER', 'UPDATE_SUPPLIER']);
  });

  it('returns 403 for SALES_REP and STOREKEEPER, and 404 for cross-business supplier', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const repA = await createTestUser({ businessId: bizA.id, role: 'SALES_REP' });
    const skA = await createTestUser({ businessId: bizA.id, role: 'STOREKEEPER' });
    const ownerA = await createTestUser({ businessId: bizA.id, role: 'BUSINESS_ADMIN' });
    const supB = await createTestSupplier(bizB.id);

    const repAuth = await loginAs('SALES_REP', { businessId: bizA.id, userId: repA.id });
    const skAuth = await loginAs('STOREKEEPER', { businessId: bizA.id, userId: skA.id });
    const ownerAuth = await loginAs('BUSINESS_ADMIN', { businessId: bizA.id, userId: ownerA.id });

    const forbiddenRep = await request(app)
      .get('/api/v1/suppliers')
      .set('Cookie', repAuth.cookieHeader);
    expect(forbiddenRep.status).toBe(403);
    expect(forbiddenRep.body.error.code).toBe('FORBIDDEN');

    const forbiddenSk = await request(app)
      .get('/api/v1/suppliers')
      .set('Cookie', skAuth.cookieHeader);
    expect(forbiddenSk.status).toBe(403);
    expect(forbiddenSk.body.error.code).toBe('FORBIDDEN');

    const crossGet = await request(app)
      .get(`/api/v1/suppliers/${supB.id}`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(crossGet.status).toBe(404);
    expect(crossGet.body.error.code).toBe('NOT_FOUND');
  });
});

