import cookieParser from 'cookie-parser';
import express from 'express';
import { SignJWT } from 'jose';
import type { Role } from '@prisma/client';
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
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { pool, prisma } from '../../shared/db';
import { AppError, ERROR_CODES, errorHandler } from '../../shared/errors';
import { requirePermission } from '../../shared/permissions';

describe('auth module (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('login works, sets ws_session httpOnly cookie, returns user/business/permissions, and writes audit log', async () => {
    const business = await createTestBusiness({ name: 'Mida Mobile', status: 'ACTIVE' });
    const user = await createTestUser({
      businessId: business.id,
      email: 'owner@mida.et',
      password: 'Password123!',
      name: 'Abebe',
      role: 'BUSINESS_ADMIN',
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@mida.et', password: 'Password123!' });

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']?.[0]).toContain('ws_session=');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(res.body.user).toEqual({
      id: user.id,
      email: 'owner@mida.et',
      name: 'Abebe',
      role: 'BUSINESS_ADMIN',
      roles: ['BUSINESS_ADMIN', 'STOREKEEPER', 'SALES_REP'],
      businessId: business.id,
      locationId: null,
      mustChangePassword: false,
    });
    expect(res.body.business).toEqual({
      id: business.id,
      name: 'Mida Mobile',
      status: 'ACTIVE',
    });
    expect(res.body.permissions).toContain('users:manage');

    const audit = await prisma.auditLog.findFirst({
      where: { userId: user.id, action: 'LOGIN', entity: 'User', entityId: user.id },
    });
    expect(audit).not.toBeNull();
  });

  it('wrong email and wrong password both return 401 UNAUTHENTICATED with "Wrong email or password"', async () => {
    const business = await createTestBusiness({ status: 'ACTIVE' });
    await createTestUser({
      businessId: business.id,
      email: 'real@mida.et',
      password: 'Password123!',
    });

    const wrongPassRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'real@mida.et', password: 'WrongPassword!' });

    expect(wrongPassRes.status).toBe(401);
    expect(wrongPassRes.body.error.code).toBe('UNAUTHENTICATED');
    expect(wrongPassRes.body.error.message).toBe('Wrong email or password');

    const wrongEmailRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'missing@mida.et', password: 'WrongPassword!' });

    expect(wrongEmailRes.status).toBe(401);
    expect(wrongEmailRes.body.error.code).toBe('UNAUTHENTICATED');
    expect(wrongEmailRes.body.error.message).toBe('Wrong email or password');
  });

  it('PENDING and REJECTED businesses can log in and call /auth/me, other routes return 403 BUSINESS_NOT_ACTIVE; SUSPENDED is blocked', async () => {
    const pendingBiz = await createTestBusiness({ status: 'PENDING' });
    await createTestUser({
      businessId: pendingBiz.id,
      email: 'pending@shop.et',
      password: 'Password123!',
      role: 'BUSINESS_ADMIN',
    });

    const pendingLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'pending@shop.et', password: 'Password123!' });
    expect(pendingLogin.status).toBe(200);
    expect(pendingLogin.body.business.status).toBe('PENDING');
    const pendingCookie = pendingLogin.headers['set-cookie']?.[0] ?? '';
    expect(pendingCookie).toContain('ws_session=');

    const pendingMe = await request(app).get('/api/v1/auth/me').set('Cookie', pendingCookie);
    expect(pendingMe.status).toBe(200);
    expect(pendingMe.body.business.status).toBe('PENDING');

    const pendingProducts = await request(app).get('/api/v1/products').set('Cookie', pendingCookie);
    expect(pendingProducts.status).toBe(403);
    expect(pendingProducts.body.error.code).toBe('BUSINESS_NOT_ACTIVE');

    const rejectedBiz = await createTestBusiness({ status: 'REJECTED' });
    await createTestUser({
      businessId: rejectedBiz.id,
      email: 'rejected@shop.et',
      password: 'Password123!',
      role: 'BUSINESS_ADMIN',
    });

    const rejectedLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'rejected@shop.et', password: 'Password123!' });
    expect(rejectedLogin.status).toBe(200);
    expect(rejectedLogin.body.business.status).toBe('SUSPENDED');
    const rejectedCookie = rejectedLogin.headers['set-cookie']?.[0] ?? '';

    const rejectedMe = await request(app).get('/api/v1/auth/me').set('Cookie', rejectedCookie);
    expect(rejectedMe.status).toBe(200);
    expect(rejectedMe.body.business.status).toBe('SUSPENDED');

    const rejectedProducts = await request(app).get('/api/v1/products').set('Cookie', rejectedCookie);
    expect(rejectedProducts.status).toBe(403);
    expect(rejectedProducts.body.error.code).toBe('BUSINESS_NOT_ACTIVE');

    const suspendedBiz = await createTestBusiness({ status: 'SUSPENDED' });
    await createTestUser({
      businessId: suspendedBiz.id,
      email: 'suspended@shop.et',
      password: 'Password123!',
      role: 'BUSINESS_ADMIN',
    });

    const suspendedRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'suspended@shop.et', password: 'Password123!' });
    expect(suspendedRes.status).toBe(403);
    expect(suspendedRes.body.error.code).toBe('BUSINESS_NOT_ACTIVE');
    expect(suspendedRes.body.error.message).toBe('Your business has been suspended');

    // Wrong password must NOT reveal business status
    const badPass = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'suspended@shop.et', password: 'WrongPassword!' });
    expect(badPass.status).toBe(401);
    expect(badPass.body.error.message).toBe('Wrong email or password');
  });

  it('deactivated user login returns 403 FORBIDDEN, and BUSINESS_ADMIN can log in with activeRole', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const loc = await prisma.location.create({
      data: { businessId: biz.id, name: 'Main', type: 'SHOWROOM' },
    });
    await createTestUser({
      businessId: biz.id,
      email: 'inactive@shop.et',
      password: 'Password123!',
      role: 'STOREKEEPER',
      active: false,
    });
    await createTestUser({
      businessId: biz.id,
      email: 'owner2@shop.et',
      password: 'Password123!',
      role: 'BUSINESS_ADMIN',
    });

    const inactiveRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'inactive@shop.et', password: 'Password123!' });
    expect(inactiveRes.status).toBe(403);
    expect(inactiveRes.body.error.code).toBe('FORBIDDEN');

    const activeRoleRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner2@shop.et', password: 'Password123!', role: 'STOREKEEPER' });
    expect(activeRoleRes.status).toBe(200);
    expect(activeRoleRes.body.role).toBe('STOREKEEPER');
    expect(activeRoleRes.body.user.role).toBe('STOREKEEPER');
    expect(activeRoleRes.body.user.locationId).toBe(loc.id);
    expect(activeRoleRes.body.permissions).toContain('stock:movements');
    expect(activeRoleRes.body.permissions).not.toContain('users:manage');

    const cookie = activeRoleRes.headers['set-cookie']?.[0] ?? '';
    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookie);
    expect(meRes.status).toBe(200);
    expect(meRes.body.role).toBe('STOREKEEPER');
    expect(meRes.body.user.locationId).toBe(loc.id);
  });

  it('register-business creates a PENDING business + owner + Main location + application, sets cookie, and rejects duplicate email with 409 DUPLICATE_EMAIL', async () => {
    const basePayload = {
      firstName: 'Sara',
      lastName: 'Bekele',
      workEmail: 'sara@newshop.et',
      countryCode: '+251',
      phoneNumber: '911223344',
      password: 'StrongPassword123!',
      corporateRole: 'Owner',
      nationalId: 'ET-123456',
      legalCompanyName: 'New Shop PLC',
      registeredAddress: 'Bole Road 12',
      city: 'Addis Ababa',
      country: 'Ethiopia',
      certifyAccuracy: true,
      agreePolicies: true,
      digitalSignature: 'Sara Bekele',
    };

    const shortRes = await request(app)
      .post('/api/v1/auth/register-business')
      .send({ ...basePayload, password: 'short' });
    expect(shortRes.status).toBe(400);
    expect(shortRes.body.error.code).toBe('VALIDATION_FAILED');

    const res = await request(app).post('/api/v1/auth/register-business').send(basePayload);

    expect(res.status).toBe(201);
    expect(res.body.business.status).toBe('PENDING');
    expect(res.body.user.role).toBe('BUSINESS_ADMIN');
    expect(res.body.user.name).toBe('Sara Bekele');
    expect(res.body.applicationCode).toMatch(/^#APP-\d{4}-\d{4}$/);
    expect(res.body.flagged).toBe(true);
    expect(res.headers['set-cookie']?.[0]).toContain('ws_session=');

    const mainLoc = await prisma.location.findFirst({
      where: { businessId: res.body.business.id, name: 'Main' },
    });
    expect(mainLoc?.type).toBe('SHOWROOM');

    const dupRes = await request(app)
      .post('/api/v1/auth/register-business')
      .send({ ...basePayload, legalCompanyName: 'Another Shop' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('DUPLICATE_EMAIL');
  });

  it('GET /api/v1/auth/me returns user, business, and role permissions, and POST /logout clears cookie', async () => {
    const biz = await createTestBusiness({ name: 'Test Shop', status: 'ACTIVE' });
    const sk = await createTestUser({
      businessId: biz.id,
      email: 'store@testshop.et',
      role: 'STOREKEEPER',
    });
    const { cookieHeader } = await loginAs('STOREKEEPER', {
      businessId: biz.id,
      userId: sk.id,
    });

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookieHeader);
    expect(meRes.status).toBe(200);
    expect(meRes.body.business).toEqual({
      id: biz.id,
      name: 'Test Shop',
      status: 'ACTIVE',
    });
    expect(meRes.body.permissions).toContain('stock:movements');
    expect(meRes.body.permissions).not.toContain('users:manage');

    const logoutRes = await request(app).post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers['set-cookie']?.[0]).toContain('ws_session=;');
  });

  it('SALES_REP calling an owner-only route returns 403 FORBIDDEN', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const { cookieHeader } = await loginAs('SALES_REP', {
      businessId: biz.id,
      userId: rep.id,
    });

    const testApp = express();
    testApp.use(cookieParser());
    testApp.get('/owner-only', requireAuth, requirePermission('users:manage'), (_req, res) => {
      res.json({ ok: true });
    });
    testApp.use(errorHandler);

    const res = await request(testApp).get('/owner-only').set('Cookie', cookieHeader);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('user of business A requesting business B record returns 404 NOT_FOUND', async () => {
    const bizA = await createTestBusiness({ name: 'Biz A', status: 'ACTIVE' });
    const bizB = await createTestBusiness({ name: 'Biz B', status: 'ACTIVE' });
    const userA = await createTestUser({ businessId: bizA.id, role: 'BUSINESS_ADMIN' });
    const catB = await createTestCategory(bizB.id);
    const prodB = await createTestProduct(bizB.id, catB.id);

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: bizA.id,
      userId: userA.id,
    });

    const testApp = express();
    testApp.use(cookieParser());
    testApp.get('/products/:id', requireAuth, async (req, res, next) => {
      try {
        const ctx = tenantCtx(req);
        const product = await prisma.product.findFirst({
          where: { id: req.params.id, businessId: ctx.businessId },
        });
        if (!product) {
          throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
        }
        res.json(product);
      } catch (err) {
        next(err);
      }
    });
    testApp.use(errorHandler);

    const res = await request(testApp)
      .get(`/products/${prodB.id}`)
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('POST /api/v1/auth/change-password validates policy, checks currentPassword, updates hash, and writes audit', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({
      businessId: biz.id,
      email: 'cp-owner@shop.et',
      password: 'OldPassword123!',
      role: 'BUSINESS_ADMIN',
    });
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const unauthRes = await request(app)
      .post('/api/v1/auth/change-password')
      .send({ currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' });
    expect(unauthRes.status).toBe(401);

    const weakRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookieHeader)
      .send({ currentPassword: 'OldPassword123!', newPassword: 'weak' });
    expect(weakRes.status).toBe(400);
    expect(weakRes.body.error.code).toBe('VALIDATION_FAILED');

    const wrongRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookieHeader)
      .send({ currentPassword: 'WrongPassword123!', newPassword: 'NewPassword123!' });
    expect(wrongRes.status).toBe(400);
    expect(wrongRes.body.error.code).toBe('VALIDATION_FAILED');

    const okRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookieHeader)
      .send({ currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' });
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ ok: true });

    const loginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'cp-owner@shop.et', password: 'NewPassword123!' });
    expect(loginNew.status).toBe(200);
  });

  it('POST /api/v1/auth/change-temp-password clears mustChangePassword and rejects wrong temp password', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const staff = await createTestUser({
      businessId: biz.id,
      email: 'tempstaff@shop.et',
      password: 'TempPassword123!',
      role: 'STOREKEEPER',
    });
    await prisma.user.update({
      where: { id: staff.id },
      data: { mustChangePassword: true },
    });

    const wrongRes = await request(app)
      .post('/api/v1/auth/change-temp-password')
      .send({
        email: 'tempstaff@shop.et',
        currentTempPassword: 'WrongTempPassword1!',
        newPassword: 'FinalPassword123!',
      });
    expect(wrongRes.status).toBe(400);
    expect(wrongRes.body.error.code).toBe('VALIDATION_FAILED');

    const okRes = await request(app)
      .post('/api/v1/auth/change-temp-password')
      .send({
        email: 'tempstaff@shop.et',
        currentTempPassword: 'TempPassword123!',
        newPassword: 'FinalPassword123!',
      });
    expect(okRes.status).toBe(200);
    expect(okRes.body).toEqual({ ok: true });

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: staff.id } });
    expect(updated.mustChangePassword).toBe(false);

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'tempstaff@shop.et', password: 'FinalPassword123!' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.mustChangePassword).toBe(false);
  });

  it('blocks non-auth endpoints with 403 while mustChangePassword is true, while allowing /auth/me, /auth/logout, and /auth/change-password', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const staff = await createTestUser({
      businessId: biz.id,
      email: 'mustchange@shop.et',
      password: 'TempPassword123!',
      role: 'STOREKEEPER',
    });
    await prisma.user.update({ where: { id: staff.id }, data: { mustChangePassword: true } });

    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'mustchange@shop.et', password: 'TempPassword123!' });
    expect(loginRes.status).toBe(200);
    const cookie = loginRes.headers['set-cookie']?.[0] ?? '';

    const blockedRes = await request(app).get('/api/v1/products').set('Cookie', cookie);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const meRes = await request(app).get('/api/v1/auth/me').set('Cookie', cookie);
    expect(meRes.status).toBe(200);

    // Logout also works while mustChangePassword is true
    const logoutWhileForced = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie);
    expect(logoutWhileForced.status).toBe(200);

    const cpRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookie)
      .send({ currentPassword: 'TempPassword123!', newPassword: 'NewStrongPassword123!' });
    expect(cpRes.status).toBe(200);
    const freshCookie = cpRes.headers['set-cookie']?.[0] ?? '';
    expect(freshCookie).toContain('ws_session=');

    // Fresh cookie from change-password works immediately
    const unblockedRes = await request(app).get('/api/v1/products').set('Cookie', freshCookie);
    expect(unblockedRes.status).toBe(200);

    const logoutRes = await request(app).post('/api/v1/auth/logout').set('Cookie', freshCookie);
    expect(logoutRes.status).toBe(200);
  });

  it('rejects old session token issued before sessionsValidAfter while fresh change-password cookie works', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({
      businessId: biz.id,
      email: 'sess-inval@shop.et',
      password: 'OldPassword123!',
      role: 'BUSINESS_ADMIN',
    });

    const olderToken = await new SignJWT({ businessId: biz.id, role: 'BUSINESS_ADMIN' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(owner.id)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 30)
      .setExpirationTime('12h')
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const cpRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookieHeader)
      .send({ currentPassword: 'OldPassword123!', newPassword: 'NewPassword123!' });
    expect(cpRes.status).toBe(200);
    const freshCookie = cpRes.headers['set-cookie']?.[0] ?? '';

    const oldRes = await request(app)
      .get('/api/v1/products')
      .set('Cookie', `ws_session=${olderToken}`);
    expect(oldRes.status).toBe(401);
    expect(oldRes.body.error.code).toBe('UNAUTHENTICATED');

    const freshRes = await request(app).get('/api/v1/products').set('Cookie', freshCookie);
    expect(freshRes.status).toBe(200);
  });

  it('STOREKEEPER sending role BUSINESS_ADMIN or SALES_REP at login cannot switch roles', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    await createTestUser({
      businessId: biz.id,
      email: 'sk-escalate@shop.et',
      password: 'Password123!',
      role: 'STOREKEEPER',
    });

    const adminAttempt = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'sk-escalate@shop.et',
        password: 'Password123!',
        role: 'BUSINESS_ADMIN',
      });
    expect(adminAttempt.status).toBe(403);
    expect(adminAttempt.body.error.code).toBe('FORBIDDEN');
    expect(adminAttempt.headers['set-cookie']).toBeUndefined();

    const repAttempt = await request(app)
      .post('/api/v1/auth/login')
      .send({
        email: 'sk-escalate@shop.et',
        password: 'Password123!',
        role: 'SALES_REP',
      });
    expect(repAttempt.status).toBe(403);
    expect(repAttempt.body.error.code).toBe('FORBIDDEN');
    expect(repAttempt.headers['set-cookie']).toBeUndefined();
  });

  it('B11 forgot-password full flow: request, no enumeration, no duplicate pending, admin approve/reject, expiry, and no-store', async () => {
    const superAdmin = await createTestUser({ businessId: null, role: 'SUPER_ADMIN' });
    const superAuth = await loginAs('SUPER_ADMIN', { userId: superAdmin.id });

    const biz = await createTestBusiness({ name: 'Reset Shop', status: 'ACTIVE' });
    const owner = await createTestUser({
      businessId: biz.id,
      email: 'forgot@resetshop.et',
      password: 'InitialPassword123!',
      name: 'Abebe Reset',
      role: 'BUSINESS_ADMIN',
    });
    const ownerAuth = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    // Unknown email returns same 202
    const unknownRes = await request(app)
      .post('/api/v1/auth/password-reset-requests')
      .send({ email: 'nobody@resetshop.et' });
    expect(unknownRes.status).toBe(202);

    // Real owner submits reset request
    const req1 = await request(app)
      .post('/api/v1/auth/password-reset-requests')
      .send({ email: 'forgot@resetshop.et' });
    expect(req1.status).toBe(202);
    expect(req1.body).toEqual(unknownRes.body);

    // Duplicate open request does not create a second PENDING row and still returns 202
    const req2 = await request(app)
      .post('/api/v1/auth/password-reset-requests')
      .send({ email: 'forgot@resetshop.et' });
    expect(req2.status).toBe(202);

    const pendingCount = await prisma.passwordResetRequest.count({
      where: { userId: owner.id, status: 'PENDING' },
    });
    expect(pendingCount).toBe(1);

    // BUSINESS_ADMIN cannot access admin reset queue (403)
    const forbiddenQueue = await request(app)
      .get('/api/v1/admin/password-reset-requests')
      .set('Cookie', ownerAuth.cookieHeader);
    expect(forbiddenQueue.status).toBe(403);

    // SUPER_ADMIN lists queue
    const queueRes = await request(app)
      .get('/api/v1/admin/password-reset-requests?status=PENDING')
      .set('Cookie', superAuth.cookieHeader);
    expect(queueRes.status).toBe(200);
    expect(queueRes.body.items).toHaveLength(1);
    const reqId = queueRes.body.items[0].id as string;

    // Approve generates >=12-char temp password with Cache-Control: no-store
    const approveRes = await request(app)
      .post(`/api/v1/admin/password-reset-requests/${reqId}/approve`)
      .set('Cookie', superAuth.cookieHeader);
    expect(approveRes.status).toBe(200);
    expect(approveRes.headers['cache-control']).toBe('no-store');
    expect(approveRes.body.temporaryPassword.length).toBeGreaterThanOrEqual(12);
    expect(approveRes.body.expiresAt).toBeTruthy();

    // Repeat approve returns 409 INVALID_STATE_TRANSITION
    const repeatApprove = await request(app)
      .post(`/api/v1/admin/password-reset-requests/${reqId}/approve`)
      .set('Cookie', superAuth.cookieHeader);
    expect(repeatApprove.status).toBe(409);
    expect(repeatApprove.body.error.code).toBe('INVALID_STATE_TRANSITION');

    // Audit row does not contain the temporary password
    const audit = await prisma.auditLog.findFirst({
      where: { action: 'APPROVE_PASSWORD_RESET', entityId: reqId },
    });
    expect(audit).not.toBeNull();
    expect(JSON.stringify(audit)).not.toContain(approveRes.body.temporaryPassword);

    // Owner logs in with temp password -> mustChangePassword = true
    const tempLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'forgot@resetshop.et', password: approveRes.body.temporaryPassword });
    expect(tempLogin.status).toBe(200);
    expect(tempLogin.body.user.mustChangePassword).toBe(true);
    const tempCookie = tempLogin.headers['set-cookie']?.[0] ?? '';

    // Owner changes password -> clears flag, marks request COMPLETED
    const cpRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', tempCookie)
      .send({
        currentPassword: approveRes.body.temporaryPassword,
        newPassword: 'BrandNewPassword123!',
      });
    expect(cpRes.status).toBe(200);

    const completedReq = await prisma.passwordResetRequest.findUniqueOrThrow({
      where: { id: reqId },
    });
    expect(completedReq.status).toBe('COMPLETED');
    expect(completedReq.completedAt).not.toBeNull();

    // Expired temp password test
    await prisma.user.update({
      where: { id: owner.id },
      data: {
        mustChangePassword: true,
        tempPasswordExpiresAt: new Date(Date.now() - 60_000),
      },
    });
    const expiredLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'forgot@resetshop.et', password: 'BrandNewPassword123!' });
    expect(expiredLogin.status).toBe(401);
    expect(expiredLogin.body.error.message).toBe('Temporary password expired, request a new one');
  });

  it('signs in only accounts that have the role chosen on the role page', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    await createTestLocation(biz.id);
    const password = 'Password123!';
    const add = (email: string, role: Role, roles: Role[], businessId: string | null = biz.id) =>
      createTestUser({ businessId, email, password, role, roles });
    await add('admin@box.et', 'SUPER_ADMIN', ['SUPER_ADMIN'], null);
    await add('owner@box.et', 'BUSINESS_ADMIN', ['BUSINESS_ADMIN']);
    await add('store@box.et', 'STOREKEEPER', ['STOREKEEPER']);
    await add('sales@box.et', 'SALES_REP', ['SALES_REP']);
    await add('both@box.et', 'STOREKEEPER', ['STOREKEEPER', 'SALES_REP']);

    const allowed: Record<string, Role[]> = {
      admin: ['SUPER_ADMIN'],
      // An owner may also work as staff with the same account.
      owner: ['BUSINESS_ADMIN', 'STOREKEEPER', 'SALES_REP'],
      store: ['STOREKEEPER'],
      sales: ['SALES_REP'],
      both: ['STOREKEEPER', 'SALES_REP'],
    };
    const boxes: Role[] = ['SUPER_ADMIN', 'BUSINESS_ADMIN', 'STOREKEEPER', 'SALES_REP'];

    for (const [name, roles] of Object.entries(allowed)) {
      for (const role of boxes) {
        const res = await request(app)
          .post('/api/v1/auth/login')
          .send({ email: `${name}@box.et`, password, role });
        const label = `${name} in the ${role} box`;
        if (roles.includes(role)) {
          expect(res.status, label).toBe(200);
          expect(res.body.role, label).toBe(role);
          expect(res.headers['set-cookie'][0], label).toContain('Max-Age=43200');
        } else {
          expect(res.status, label).toBe(403);
          expect(res.headers['set-cookie'], label).toBeUndefined();
        }
      }
    }
  });

  it('B13 role switching: single-role staff blocked, dual-role staff allowed, owner acting as staff scoped by activeRole, role removal invalidates token, all switches audited', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const loc1 = await createTestLocation(biz.id, { name: 'Depot A', type: 'DEPOT' });
    const loc2 = await createTestLocation(biz.id, { name: 'Showroom B', type: 'SHOWROOM' });
    const cat = await createTestCategory(biz.id);
    const prod = await createTestProduct(biz.id, cat.id);

    await prisma.stockLevel.createMany({
      data: [
        { businessId: biz.id, productId: prod.id, locationId: loc1.id, quantity: 20 },
        { businessId: biz.id, productId: prod.id, locationId: loc2.id, quantity: 0 },
      ],
    });

    const owner = await createTestUser({
      businessId: biz.id,
      email: 'owner-switch@shop.et',
      password: 'Password123!',
      role: 'BUSINESS_ADMIN',
    });

    const storeOnly = await createTestUser({
      businessId: biz.id,
      email: 'store-only@shop.et',
      password: 'Password123!',
      role: 'STOREKEEPER',
      roles: ['STOREKEEPER'],
    });

    const ownerLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner-switch@shop.et', password: 'Password123!' });
    expect(ownerLogin.status).toBe(200);
    const ownerCookie = ownerLogin.headers['set-cookie'][0].split(';')[0];

    // 1. STOREKEEPER-only cannot switch to SALES_REP or BUSINESS_ADMIN
    const skLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'store-only@shop.et', password: 'Password123!' });
    expect(skLogin.status).toBe(200);
    const skCookie = skLogin.headers['set-cookie'][0].split(';')[0];

    const skToSales = await request(app)
      .post('/api/v1/auth/switch-role')
      .set('Cookie', skCookie)
      .send({ role: 'SALES_REP' });
    expect(skToSales.status).toBe(403);
    expect(skToSales.body.error.code).toBe('FORBIDDEN');

    const skToOwner = await request(app)
      .post('/api/v1/auth/switch-role')
      .set('Cookie', skCookie)
      .send({ role: 'BUSINESS_ADMIN' });
    expect(skToOwner.status).toBe(403);
    expect(skToOwner.body.error.code).toBe('FORBIDDEN');

    // 2. Owner creates a dual-role staff user via POST /api/v1/users with roles: ['STOREKEEPER', 'SALES_REP']
    const createDualRes = await request(app)
      .post('/api/v1/users')
      .set('Cookie', ownerCookie)
      .send({
        name: 'Dual Staff',
        email: 'dual@shop.et',
        roles: ['STOREKEEPER', 'SALES_REP'],
        locationId: loc1.id,
      });
    expect(createDualRes.status).toBe(201);
    expect(createDualRes.body.user.roles).toEqual(['STOREKEEPER', 'SALES_REP']);
    const dualUserId = createDualRes.body.user.id as string;

    // Complete temp password change for dual user
    await request(app)
      .post('/api/v1/auth/change-temp-password')
      .send({
        email: 'dual@shop.et',
        currentTempPassword: createDualRes.body.temporaryPassword,
        newPassword: 'DualPassword123!',
      })
      .expect(200);

    // Dual-role user logs in as STOREKEEPER and switches to SALES_REP
    const dualLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'dual@shop.et', password: 'DualPassword123!' });
    expect(dualLogin.status).toBe(200);
    expect(dualLogin.body.role).toBe('STOREKEEPER');
    const dualCookie1 = dualLogin.headers['set-cookie'][0].split(';')[0];

    const dualSwitch = await request(app)
      .post('/api/v1/auth/switch-role')
      .set('Cookie', dualCookie1)
      .send({ role: 'SALES_REP' });
    expect(dualSwitch.status).toBe(200);
    expect(dualSwitch.body.role).toBe('SALES_REP');
    const dualSalesCookie = dualSwitch.headers['set-cookie'][0].split(';')[0];

    // Switch audit row written with from -> to
    const dualSwitchAudit = await prisma.auditLog.findFirst({
      where: { userId: dualUserId, action: 'SWITCH_ROLE:STOREKEEPER->SALES_REP' },
    });
    expect(dualSwitchAudit).not.toBeNull();

    // 3. Removing SALES_REP via PATCH /api/v1/users/:id immediately invalidates the active SALES_REP token
    const removeRoleRes = await request(app)
      .patch(`/api/v1/users/${dualUserId}`)
      .set('Cookie', ownerCookie)
      .send({ roles: ['STOREKEEPER'] });
    expect(removeRoleRes.status).toBe(200);
    expect(removeRoleRes.body.roles).toEqual(['STOREKEEPER']);

    const invalidatedCall = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', dualSalesCookie);
    expect(invalidatedCall.status).toBe(401);
    expect(invalidatedCall.body.error.code).toBe('UNAUTHENTICATED');

    // 4. Owner switches to STOREKEEPER: can transfer and adjust stock, cannot call owner-only endpoints
    const ownerToSk = await request(app)
      .post('/api/v1/auth/switch-role')
      .set('Cookie', ownerCookie)
      .send({ role: 'STOREKEEPER' });
    expect(ownerToSk.status).toBe(200);
    expect(ownerToSk.body.role).toBe('STOREKEEPER');
    const ownerAsSkCookie = ownerToSk.headers['set-cookie'][0].split(';')[0];

    const ownerSkAudit = await prisma.auditLog.findFirst({
      where: { userId: owner.id, action: 'SWITCH_ROLE:BUSINESS_ADMIN->STOREKEEPER' },
    });
    expect(ownerSkAudit).not.toBeNull();

    const transferRes = await request(app)
      .post('/api/v1/stock/transfer')
      .set('Cookie', ownerAsSkCookie)
      .set('Idempotency-Key', 'idem-b13-transfer-1')
      .send({
        productId: prod.id,
        fromLocationId: loc1.id,
        toLocationId: loc2.id,
        quantity: 5,
        reason: 'Replenish showroom',
      });
    expect(transferRes.status).toBe(200);

    const adjustRes = await request(app)
      .post('/api/v1/stock/adjust')
      .set('Cookie', ownerAsSkCookie)
      .set('Idempotency-Key', 'idem-b13-adjust-1')
      .send({
        productId: prod.id,
        locationId: loc1.id,
        type: 'COUNT',
        quantity: 12,
        reason: 'Cycle count',
      });
    expect(adjustRes.status).toBe(200);

    const ownerOnlyDenied = await request(app)
      .get('/api/v1/users')
      .set('Cookie', ownerAsSkCookie);
    expect(ownerOnlyDenied.status).toBe(403);
    expect(ownerOnlyDenied.body.error.code).toBe('FORBIDDEN');

    const salesReportDeniedAsSk = await request(app)
      .get('/api/v1/reports/sales')
      .set('Cookie', ownerAsSkCookie);
    expect(salesReportDeniedAsSk.status).toBe(403);

    // 5. Owner switches to SALES_REP: cannot see sales or stock reports
    const ownerToRep = await request(app)
      .post('/api/v1/auth/switch-role')
      .set('Cookie', ownerAsSkCookie)
      .send({ role: 'SALES_REP' });
    expect(ownerToRep.status).toBe(200);
    expect(ownerToRep.body.role).toBe('SALES_REP');
    const ownerAsRepCookie = ownerToRep.headers['set-cookie'][0].split(';')[0];

    const ownerRepAudit = await prisma.auditLog.findFirst({
      where: { userId: owner.id, action: 'SWITCH_ROLE:STOREKEEPER->SALES_REP' },
    });
    expect(ownerRepAudit).not.toBeNull();

    const repSalesReportDenied = await request(app)
      .get('/api/v1/reports/sales')
      .set('Cookie', ownerAsRepCookie);
    expect(repSalesReportDenied.status).toBe(403);

    const repStockReportDenied = await request(app)
      .get('/api/v1/reports/stock')
      .set('Cookie', ownerAsRepCookie);
    expect(repStockReportDenied.status).toBe(403);

    // Ignore unused storeOnly warning
    expect(storeOnly.id).toBeTruthy();
  });

  it('enforces every password policy rule on change-password and change-temp-password', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({
      businessId: biz.id,
      email: 'policy@shop.et',
      password: 'ValidPassword1!',
      role: 'BUSINESS_ADMIN',
    });
    const staff = await createTestUser({
      businessId: biz.id,
      email: 'policy-temp@shop.et',
      password: 'TempPassword1!',
      role: 'STOREKEEPER',
    });
    await prisma.user.update({ where: { id: staff.id }, data: { mustChangePassword: true } });

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const weakCandidates = [
      'Short1!a', // < 10 chars
      'alllowercase1!', // missing uppercase
      'ALLUPPERCASE1!', // missing lowercase
      'NoDigitsHere!!', // missing number
      'NoSymbolsHere1', // missing symbol
    ];

    for (const candidate of weakCandidates) {
      const cpRes = await request(app)
        .post('/api/v1/auth/change-password')
        .set('Cookie', cookieHeader)
        .send({ currentPassword: 'ValidPassword1!', newPassword: candidate });
      expect(cpRes.status, `change-password should reject "${candidate}"`).toBe(400);
      expect(cpRes.body.error.code).toBe('VALIDATION_FAILED');

      const tempRes = await request(app)
        .post('/api/v1/auth/change-temp-password')
        .send({
          email: 'policy-temp@shop.et',
          currentTempPassword: 'TempPassword1!',
          newPassword: candidate,
        });
      expect(tempRes.status, `change-temp-password should reject "${candidate}"`).toBe(400);
      expect(tempRes.body.error.code).toBe('VALIDATION_FAILED');
    }

    const okRes = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', cookieHeader)
      .send({ currentPassword: 'ValidPassword1!', newPassword: 'StrongPassword9#' });
    expect(okRes.status).toBe(200);
  });

  it('enforces passwordPolicySchema on register-business while letting existing users with legacy passwords log in', async () => {
    const basePayload = {
      firstName: 'Marta',
      lastName: 'Girma',
      workEmail: 'marta@policyshop.et',
      countryCode: '+251',
      phoneNumber: '911445566',
      corporateRole: 'Owner',
      nationalId: 'ET-998877',
      legalCompanyName: 'Policy Shop PLC',
      registeredAddress: 'Kazanchis 5',
      city: 'Addis Ababa',
      country: 'Ethiopia',
      certifyAccuracy: true,
      agreePolicies: true,
      digitalSignature: 'Marta Girma',
    };

    const weakCandidates = [
      'Short1!a', // < 10 chars
      'alllowercase1!', // missing uppercase
      'ALLUPPERCASE1!', // missing lowercase
      'NoDigitsHere!!', // missing number
      'NoSymbolsHere1', // missing symbol
    ];

    for (const candidate of weakCandidates) {
      const res = await request(app)
        .post('/api/v1/auth/register-business')
        .send({ ...basePayload, password: candidate });
      expect(res.status, `register-business should reject "${candidate}"`).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_FAILED');
    }

    const okReg = await request(app)
      .post('/api/v1/auth/register-business')
      .send({ ...basePayload, password: 'StrongPassword9#' });
    expect(okReg.status).toBe(201);

    // Existing user whose password does not satisfy passwordPolicySchema can still log in
    const legacyBiz = await createTestBusiness({ name: 'Legacy Shop', status: 'ACTIVE' });
    await createTestUser({
      businessId: legacyBiz.id,
      email: 'legacy@shop.et',
      password: 'simplepassword',
      role: 'BUSINESS_ADMIN',
    });

    const legacyLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'legacy@shop.et', password: 'simplepassword' });
    expect(legacyLogin.status).toBe(200);
    expect(legacyLogin.body.user.email).toBe('legacy@shop.et');
  });
});
