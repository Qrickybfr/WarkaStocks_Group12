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
  createTestLocation,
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

  it('lists only the current business locations with expected fields', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });

    const repA = await createTestUser({ businessId: bizA.id, role: 'SALES_REP' });
    const locA1 = await createTestLocation(bizA.id, {
      name: 'Main Depot',
      type: 'DEPOT',
      address: 'Bole Road',
    });
    const locA2 = await prisma.location.create({
      data: {
        businessId: bizA.id,
        name: 'Piassa Showroom',
        type: 'SHOWROOM',
        address: null,
        active: false,
      },
    });
    await createTestLocation(bizB.id, {
      name: 'Other Business Branch',
      type: 'SHOWROOM',
    });

    const { cookieHeader } = await loginAs('SALES_REP', {
      businessId: bizA.id,
      userId: repA.id,
    });

    const res = await request(app)
      .get('/api/v1/locations')
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items).toEqual([
      {
        id: locA1.id,
        name: 'Main Depot',
        type: 'DEPOT',
        address: 'Bole Road',
        active: true,
      },
      {
        id: locA2.id,
        name: 'Piassa Showroom',
        type: 'SHOWROOM',
        address: null,
        active: false,
      },
    ]);
  });

  it('requires authentication and locations:read permission', async () => {
    const unauthRes = await request(app).get('/api/v1/locations');
    expect(unauthRes.status).toBe(401);

    const superAdmin = await createTestUser({ businessId: null, role: 'SUPER_ADMIN' });
    const { cookieHeader } = await loginAs('SUPER_ADMIN', {
      businessId: null,
      userId: superAdmin.id,
    });

    const forbiddenRes = await request(app)
      .get('/api/v1/locations')
      .set('Cookie', cookieHeader);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');
  });
});
