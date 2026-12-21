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
  createTestUser,
  loginAs,
  truncateAllTables,
} from '../../../tests/helpers';
import { app } from '../../app';
import { pool, prisma } from '../../shared/db';

describe('business profile module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('owner can get and update business profile, reflected in /auth/me; non-owner gets 403', async () => {
    const biz = await createTestBusiness({ name: 'Mida Original', status: 'ACTIVE' });
    const owner = await createTestUser({
      businessId: biz.id,
      email: 'owner@mida.et',
      name: 'Abebe',
      role: 'BUSINESS_ADMIN',
    });
    const staff = await createTestUser({
      businessId: biz.id,
      email: 'staff@mida.et',
      role: 'STOREKEEPER',
    });

    const ownerAuth = await loginAs('BUSINESS_ADMIN', { businessId: biz.id, userId: owner.id });
    const staffAuth = await loginAs('STOREKEEPER', { businessId: biz.id, userId: staff.id });

    const forbiddenRes = await request(app)
      .get('/api/v1/business/profile')
      .set('Cookie', staffAuth.cookieHeader);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    const getRes = await request(app)
      .get('/api/v1/business/profile')
      .set('Cookie', ownerAuth.cookieHeader);
    expect(getRes.status).toBe(200);
    expect(getRes.body).toEqual({
      name: 'Mida Original',
      phone: null,
      address: null,
      ownerName: 'Abebe',
      ownerEmail: 'owner@mida.et',
    });

    const patchRes = await request(app)
      .patch('/api/v1/business/profile')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ name: 'Mida Updated', phone: '+251911000000', address: 'Bole Medhanialem' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.name).toBe('Mida Updated');
    expect(patchRes.body.phone).toBe('+251911000000');

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', ownerAuth.cookieHeader);
    expect(meRes.status).toBe(200);
    expect(meRes.body.business.name).toBe('Mida Updated');
  });
});

