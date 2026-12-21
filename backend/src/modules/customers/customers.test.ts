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
  createTestCustomer,
  createTestUser,
  loginAs,
  truncateAllTables,
} from '../../../tests/helpers';
import { app } from '../../app';
import { pool, prisma } from '../../shared/db';

describe('customers module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('creates, lists with pg_trgm search, gets, and updates customers with audit logs', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const { cookieHeader } = await loginAs('SALES_REP', {
      businessId: biz.id,
      userId: rep.id,
    });

    const createRes = await request(app)
      .post('/api/v1/customers')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Bole Electronics',
        phone: '+251911223344',
        email: 'info@bole.et',
        address: 'Bole, Addis Ababa',
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.name).toBe('Bole Electronics');

    await createTestCustomer(biz.id, { name: 'Merkato Traders', phone: '+251922000000' });

    const searchRes = await request(app)
      .get('/api/v1/customers?q=Bole')
      .set('Cookie', cookieHeader);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.total).toBe(1);
    expect(searchRes.body.items[0].id).toBe(createRes.body.id);

    const getRes = await request(app)
      .get(`/api/v1/customers/${createRes.body.id}`)
      .set('Cookie', cookieHeader);
    expect(getRes.status).toBe(200);
    expect(getRes.body.phone).toBe('+251911223344');

    const patchRes = await request(app)
      .patch(`/api/v1/customers/${createRes.body.id}`)
      .set('Cookie', cookieHeader)
      .send({ name: 'Bole Electronics PLC', address: 'Piassa' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.name).toBe('Bole Electronics PLC');
    expect(patchRes.body.address).toBe('Piassa');

    const logs = await prisma.auditLog.findMany({
      where: { businessId: biz.id, entity: 'Customer', entityId: createRes.body.id },
    });
    expect(logs.map((l) => l.action).sort()).toEqual(['CREATE_CUSTOMER', 'UPDATE_CUSTOMER']);
  });

  it('returns 403 FORBIDDEN for STOREKEEPER and 404 NOT_FOUND for cross-business customer', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const skA = await createTestUser({ businessId: bizA.id, role: 'STOREKEEPER' });
    const repA = await createTestUser({ businessId: bizA.id, role: 'SALES_REP' });
    const custB = await createTestCustomer(bizB.id);

    const skAuth = await loginAs('STOREKEEPER', { businessId: bizA.id, userId: skA.id });
    const repAuth = await loginAs('SALES_REP', { businessId: bizA.id, userId: repA.id });

    const forbiddenRes = await request(app)
      .get('/api/v1/customers')
      .set('Cookie', skAuth.cookieHeader);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    const crossGet = await request(app)
      .get(`/api/v1/customers/${custB.id}`)
      .set('Cookie', repAuth.cookieHeader);
    expect(crossGet.status).toBe(404);
    expect(crossGet.body.error.code).toBe('NOT_FOUND');

    const crossPatch = await request(app)
      .patch(`/api/v1/customers/${custB.id}`)
      .set('Cookie', repAuth.cookieHeader)
      .send({ name: 'Nope' });
    expect(crossPatch.status).toBe(404);
    expect(crossPatch.body.error.code).toBe('NOT_FOUND');
  });

  it('updates customer email and clears it with null', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const cust = await createTestCustomer(biz.id, { email: 'old@example.com' });
    const { cookieHeader } = await loginAs('SALES_REP', {
      businessId: biz.id,
      userId: rep.id,
    });

    const updateRes = await request(app)
      .patch(`/api/v1/customers/${cust.id}`)
      .set('Cookie', cookieHeader)
      .send({ email: 'new@example.com' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.email).toBe('new@example.com');

    const clearRes = await request(app)
      .patch(`/api/v1/customers/${cust.id}`)
      .set('Cookie', cookieHeader)
      .send({ email: null });
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.email).toBeNull();

    const invalidRes = await request(app)
      .patch(`/api/v1/customers/${cust.id}`)
      .set('Cookie', cookieHeader)
      .send({ email: 'not-an-email' });
    expect(invalidRes.status).toBe(400);
  });
});

