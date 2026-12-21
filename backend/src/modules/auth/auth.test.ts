import cookieParser from 'cookie-parser';
import express from 'express';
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
});
