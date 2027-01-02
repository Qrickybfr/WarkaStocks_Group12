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

describe('admin-businesses module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('lists businesses with owner name and email and no stock/sales fields', async () => {
    const superAdmin = await createTestUser({
      businessId: null,
      email: 'super@warka.et',
      role: 'SUPER_ADMIN',
    });
    const biz = await createTestBusiness({ name: 'Mida Mobile', status: 'PENDING' });
    await createTestUser({
      businessId: biz.id,
      email: 'owner@mida.et',
      name: 'Abebe',
      role: 'BUSINESS_ADMIN',
    });

    const { cookieHeader } = await loginAs('SUPER_ADMIN', { userId: superAdmin.id });

    const res = await request(app)
      .get('/api/v1/admin/businesses?status=PENDING')
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0]).toEqual({
      id: biz.id,
      name: 'Mida Mobile',
      status: 'PENDING',
      phone: null,
      address: null,
      createdAt: biz.createdAt.toISOString(),
      deletionDate: null,
      ownerName: 'Abebe',
      ownerEmail: 'owner@mida.et',
      application: null,
    });
    expect(res.body.items[0]).not.toHaveProperty('stockLevels');
    expect(res.body.items[0]).not.toHaveProperty('salesOrders');
    expect(res.body.items[0]).not.toHaveProperty('customers');
    expect(Object.keys(res.body.items[0]).sort()).toEqual([
      'address',
      'application',
      'createdAt',
      'deletionDate',
      'id',
      'name',
      'ownerEmail',
      'ownerName',
      'phone',
      'status',
    ]);
  });

  it('performs approve, suspend, reactivate, and reject transitions and writes audit logs', async () => {
    const superAdmin = await createTestUser({
      businessId: null,
      role: 'SUPER_ADMIN',
    });
    const { cookieHeader } = await loginAs('SUPER_ADMIN', { userId: superAdmin.id });

    const biz1 = await createTestBusiness({ name: 'Shop 1', status: 'PENDING' });
    const biz2 = await createTestBusiness({ name: 'Shop 2', status: 'PENDING' });

    // PENDING -> ACTIVE
    const approveRes = await request(app)
      .post(`/api/v1/admin/businesses/${biz1.id}/approve`)
      .set('Cookie', cookieHeader);
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.status).toBe('ACTIVE');

    // ACTIVE -> SUSPENDED
    const suspendRes = await request(app)
      .post(`/api/v1/admin/businesses/${biz1.id}/suspend`)
      .set('Cookie', cookieHeader);
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.status).toBe('SUSPENDED');

    // SUSPENDED -> ACTIVE
    const reactivateRes = await request(app)
      .post(`/api/v1/admin/businesses/${biz1.id}/reactivate`)
      .set('Cookie', cookieHeader);
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.status).toBe('ACTIVE');

    // PENDING -> REJECTED
    const rejectRes = await request(app)
      .post(`/api/v1/admin/businesses/${biz2.id}/reject`)
      .set('Cookie', cookieHeader);
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.status).toBe('REJECTED');

    const logs = await prisma.auditLog.findMany({
      where: { entity: 'Business', entityId: biz1.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(logs.map((l) => l.action)).toEqual([
      'APPROVE_BUSINESS',
      'SUSPEND_BUSINESS',
      'REACTIVATE_BUSINESS',
    ]);
    expect(logs.every((l) => l.businessId === biz1.id)).toBe(true);
  });

  it('returns 409 INVALID_STATE_TRANSITION for invalid transitions and 404 for unknown id', async () => {
    const superAdmin = await createTestUser({ businessId: null, role: 'SUPER_ADMIN' });
    const { cookieHeader } = await loginAs('SUPER_ADMIN', { userId: superAdmin.id });
    const activeBiz = await createTestBusiness({ status: 'ACTIVE' });

    const invalidRes = await request(app)
      .post(`/api/v1/admin/businesses/${activeBiz.id}/approve`)
      .set('Cookie', cookieHeader);
    expect(invalidRes.status).toBe(409);
    expect(invalidRes.body.error.code).toBe('INVALID_STATE_TRANSITION');

    const missingRes = await request(app)
      .post('/api/v1/admin/businesses/non-existent-id/approve')
      .set('Cookie', cookieHeader);
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 403 FORBIDDEN for BUSINESS_ADMIN and blocks users of suspended businesses from the API', async () => {
    const superAdmin = await createTestUser({ businessId: null, role: 'SUPER_ADMIN' });
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });

    const ownerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const superAuth = await loginAs('SUPER_ADMIN', { userId: superAdmin.id });

    // BUSINESS_ADMIN cannot call admin-businesses
    const forbiddenRes = await request(app)
      .get('/api/v1/admin/businesses')
      .set('Cookie', ownerAuth.cookieHeader);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    // Owner can call /products while ACTIVE
    const beforeSuspend = await request(app)
      .get('/api/v1/products')
      .set('Cookie', ownerAuth.cookieHeader);
    expect(beforeSuspend.status).toBe(200);

    // Super admin suspends the business
    const suspendRes = await request(app)
      .post(`/api/v1/admin/businesses/${biz.id}/suspend`)
      .set('Cookie', superAuth.cookieHeader);
    expect(suspendRes.status).toBe(200);

    // Owner's existing cookie is now blocked with 403 BUSINESS_NOT_ACTIVE
    const afterSuspend = await request(app)
      .get('/api/v1/products')
      .set('Cookie', ownerAuth.cookieHeader);
    expect(afterSuspend.status).toBe(403);
    expect(afterSuspend.body.error.code).toBe('BUSINESS_NOT_ACTIVE');
  });

  it('returns application fields in /admin/businesses, syncs application status, and serves /admin/dashboard', async () => {
    const superAdmin = await createTestUser({ businessId: null, role: 'SUPER_ADMIN' });
    const superAuth = await loginAs('SUPER_ADMIN', { userId: superAdmin.id });

    const regRes = await request(app).post('/api/v1/auth/register-business').send({
      firstName: 'Hawi',
      lastName: 'Girma',
      workEmail: 'hawi@appdemo.et',
      countryCode: '+251',
      phoneNumber: '911334455',
      password: 'StrongPassword123!',
      corporateRole: 'Founder',
      nationalId: 'ET-9999',
      legalCompanyName: 'Hawi Trading PLC',
      registeredAddress: 'Kazanchis 5',
      city: 'Addis Ababa',
      country: 'Ethiopia',
      certifyAccuracy: true,
      agreePolicies: true,
      digitalSignature: 'Hawi Girma',
    });
    expect(regRes.status).toBe(201);

    const listRes = await request(app)
      .get('/api/v1/admin/businesses?status=PENDING')
      .set('Cookie', superAuth.cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items[0].application).toMatchObject({
      applicationCode: regRes.body.applicationCode,
      status: 'AWAITING_REVIEW',
      flagged: true,
      legalCompanyName: 'Hawi Trading PLC',
    });
    expect(listRes.body.items[0].application).not.toHaveProperty('nationalId');

    const dashBefore = await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Cookie', superAuth.cookieHeader);
    expect(dashBefore.status).toBe(200);
    expect(dashBefore.body.counts).toEqual({
      totalBusinesses: 1,
      pendingApplications: 1,
      approvedBusinesses: 0,
      suspendedBusinesses: 0,
    });
    expect(dashBefore.body.applications).toHaveLength(1);
    expect(dashBefore.body.registrationsByDay.length).toBeGreaterThanOrEqual(1);

    await request(app)
      .post(`/api/v1/admin/businesses/${regRes.body.business.id}/approve`)
      .set('Cookie', superAuth.cookieHeader);

    const appAfter = await prisma.businessApplication.findUniqueOrThrow({
      where: { businessId: regRes.body.business.id },
    });
    expect(appAfter.status).toBe('APPROVED');
  });
});

