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
import { passwordPolicySchema } from '../auth/schema';

describe('users module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('lists users without passwordHash, creates STOREKEEPER/SALES_REP with temp password & default location, and rejects duplicate email with 409', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const mainLoc = await prisma.location.create({
      data: { businessId: biz.id, name: 'Main', type: 'SHOWROOM' },
    });
    const owner = await createTestUser({
      businessId: biz.id,
      email: 'owner@shop.et',
      role: 'BUSINESS_ADMIN',
    });
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const createRes = await request(app)
      .post('/api/v1/users')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Dawit',
        email: 'dawit@shop.et',
        role: 'STOREKEEPER',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.user.role).toBe('STOREKEEPER');
    expect(createRes.body.user.isActive).toBe(true);
    expect(createRes.body.user.mustChangePassword).toBe(true);
    expect(createRes.body.user.locationId).toBe(mainLoc.id);
    expect(typeof createRes.body.temporaryPassword).toBe('string');
    expect(createRes.body.temporaryPassword.length).toBeGreaterThanOrEqual(10);
    expect(createRes.body.user).not.toHaveProperty('passwordHash');

    const dupRes = await request(app)
      .post('/api/v1/users')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Dawit 2',
        email: 'dawit@shop.et',
        role: 'SALES_REP',
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_EMAIL');

    // Creating BUSINESS_ADMIN fails validation
    const badRoleRes = await request(app)
      .post('/api/v1/users')
      .set('Cookie', cookieHeader)
      .send({
        name: 'Admin 2',
        email: 'admin2@shop.et',
        role: 'BUSINESS_ADMIN',
      });
    expect(badRoleRes.status).toBe(400);
    expect(badRoleRes.body.error.code).toBe('VALIDATION_FAILED');

    const listRes = await request(app).get('/api/v1/users').set('Cookie', cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.total).toBe(2);
    expect(listRes.body.items[0]).not.toHaveProperty('passwordHash');

    const audit = await prisma.auditLog.findFirst({
      where: { businessId: biz.id, action: 'CREATE_USER', entityId: createRes.body.user.id },
    });
    expect(audit).not.toBeNull();
  });

  it('updates role (not self or owner), deactivates user (not self), and blocks deactivated user from login & API', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({
      businessId: biz.id,
      email: 'owner@shop.et',
      role: 'BUSINESS_ADMIN',
    });
    const otherOwner = await createTestUser({
      businessId: biz.id,
      email: 'coowner@shop.et',
      role: 'BUSINESS_ADMIN',
    });
    const staff = await createTestUser({
      businessId: biz.id,
      email: 'staff@shop.et',
      password: 'StrongPassword123!',
      role: 'STOREKEEPER',
    });

    const ownerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });
    const staffAuth = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: staff.id,
    });

    // Cannot change own role
    const selfRoleRes = await request(app)
      .patch(`/api/v1/users/${owner.id}`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ role: 'SALES_REP' });
    expect(selfRoleRes.status).toBe(403);

    // Cannot change another owner account's role
    const ownerRoleRes = await request(app)
      .patch(`/api/v1/users/${otherOwner.id}`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ role: 'SALES_REP' });
    expect(ownerRoleRes.status).toBe(403);

    // Update staff name and role STOREKEEPER -> SALES_REP
    const patchRes = await request(app)
      .patch(`/api/v1/users/${staff.id}`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ name: 'Dawit Updated', role: 'SALES_REP' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.name).toBe('Dawit Updated');
    expect(patchRes.body.role).toBe('SALES_REP');

    // Empty PATCH body fails validation
    const emptyPatchRes = await request(app)
      .patch(`/api/v1/users/${staff.id}`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({});
    expect(emptyPatchRes.status).toBe(400);
    expect(emptyPatchRes.body.error.code).toBe('VALIDATION_FAILED');

    // Cannot deactivate self
    const selfDeactRes = await request(app)
      .post(`/api/v1/users/${owner.id}/deactivate`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(selfDeactRes.status).toBe(403);

    // Reset staff password
    const resetRes = await request(app)
      .post(`/api/v1/users/${staff.id}/reset-password`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(resetRes.status).toBe(200);
    expect(typeof resetRes.body.temporaryPassword).toBe('string');

    // Cannot reset owner password
    const ownerResetRes = await request(app)
      .post(`/api/v1/users/${otherOwner.id}/reset-password`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(ownerResetRes.status).toBe(403);

    // Deactivate staff
    const deactRes = await request(app)
      .post(`/api/v1/users/${staff.id}/deactivate`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(deactRes.status).toBe(200);
    expect(deactRes.body.isActive).toBe(false);

    // Cannot reset inactive user's password
    const inactiveResetRes = await request(app)
      .post(`/api/v1/users/${staff.id}/reset-password`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(inactiveResetRes.status).toBe(403);

    // Deactivated user cannot sign in
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staff@shop.et', password: resetRes.body.temporaryPassword });
    expect(loginRes.status).toBe(403);
    expect(loginRes.body.error.code).toBe('FORBIDDEN');

    // Deactivated user's existing cookie is rejected
    const apiRes = await request(app)
      .get('/api/v1/products')
      .set('Cookie', staffAuth.cookieHeader);
    expect(apiRes.status).toBe(401);
    expect(apiRes.body.error.code).toBe('UNAUTHENTICATED');

    const logs = await prisma.auditLog.findMany({
      where: { businessId: biz.id, entityId: staff.id },
    });
    expect(logs.map((l) => l.action).sort()).toEqual([
      'DEACTIVATE_USER',
      'LOGIN_FAILED',
      'RESET_USER_PASSWORD',
      'UPDATE_USER_ROLE',
    ]);
  });

  it('returns 403 for non-owner and 404 for cross-business user', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const ownerA = await createTestUser({ businessId: bizA.id, role: 'BUSINESS_ADMIN' });
    const repA = await createTestUser({ businessId: bizA.id, role: 'SALES_REP' });
    const staffB = await createTestUser({ businessId: bizB.id, role: 'STOREKEEPER' });

    const ownerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: bizA.id,
      userId: ownerA.id,
    });
    const repAuth = await loginAs('SALES_REP', {
      businessId: bizA.id,
      userId: repA.id,
    });

    const forbiddenRes = await request(app)
      .get('/api/v1/users')
      .set('Cookie', repAuth.cookieHeader);
    expect(forbiddenRes.status).toBe(403);
    expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');

    const crossPatch = await request(app)
      .patch(`/api/v1/users/${staffB.id}`)
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ role: 'SALES_REP' });
    expect(crossPatch.status).toBe(404);
    expect(crossPatch.body.error.code).toBe('NOT_FOUND');

    const crossDeact = await request(app)
      .post(`/api/v1/users/${staffB.id}/deactivate`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(crossDeact.status).toBe(404);
    expect(crossDeact.body.error.code).toBe('NOT_FOUND');
  });

  it('generates unique policy-compliant temporary passwords, rejects case-insensitive duplicate emails, and invalidates old password and sessions on reset', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    await createTestLocation(biz.id, { name: 'Main', type: 'SHOWROOM' });
    const owner = await createTestUser({
      businessId: biz.id,
      email: 'owner-pw@shop.et',
      role: 'BUSINESS_ADMIN',
    });
    const ownerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const first = await request(app)
      .post('/api/v1/users')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ name: 'Staff One', email: 'staff1@shop.et', role: 'STOREKEEPER' });
    const second = await request(app)
      .post('/api/v1/users')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ name: 'Staff Two', email: 'staff2@shop.et', role: 'SALES_REP' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const firstTemp = first.body.temporaryPassword as string;
    const secondTemp = second.body.temporaryPassword as string;
    expect(passwordPolicySchema.safeParse(firstTemp).success).toBe(true);
    expect(passwordPolicySchema.safeParse(secondTemp).success).toBe(true);
    expect(firstTemp).not.toBe(secondTemp);

    // Case-insensitive duplicate email returns 409 DUPLICATE_EMAIL
    const caseDup = await request(app)
      .post('/api/v1/users')
      .set('Cookie', ownerAuth.cookieHeader)
      .send({ name: 'Dup Case', email: 'STAFF1@SHOP.ET', role: 'SALES_REP' });
    expect(caseDup.status).toBe(409);
    expect(caseDup.body.error.code).toBe('DUPLICATE_EMAIL');

    // Staff can sign in with initial temporary password and gets mustChangePassword: true
    const loginFirst = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staff1@shop.et', password: firstTemp });
    expect(loginFirst.status).toBe(200);
    expect(loginFirst.body.user.mustChangePassword).toBe(true);
    const preResetCookie = loginFirst.headers['set-cookie']?.[0]?.split(';')[0] ?? '';

    // Advance past JWT second-level iat granularity before resetting password
    await new Promise((resolve) => setTimeout(resolve, 1100));

    // Reset generates a different policy-compliant temporary password
    const resetRes = await request(app)
      .post(`/api/v1/users/${first.body.user.id}/reset-password`)
      .set('Cookie', ownerAuth.cookieHeader);
    expect(resetRes.status).toBe(200);
    const nextTemp = resetRes.body.temporaryPassword as string;
    expect(nextTemp).not.toBe(firstTemp);
    expect(passwordPolicySchema.safeParse(nextTemp).success).toBe(true);

    // Old password is rejected
    const loginOld = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staff1@shop.et', password: firstTemp });
    expect(loginOld.status).toBe(401);
    expect(loginOld.body.error.code).toBe('UNAUTHENTICATED');

    // Session cookie issued before reset is invalidated
    const staleSession = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', preResetCookie);
    expect(staleSession.status).toBe(401);
    expect(staleSession.body.error.code).toBe('UNAUTHENTICATED');

    // New temporary password succeeds and requires password change
    const loginNext = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staff1@shop.et', password: nextTemp });
    expect(loginNext.status).toBe(200);
    expect(loginNext.body.user.mustChangePassword).toBe(true);
  });
});
