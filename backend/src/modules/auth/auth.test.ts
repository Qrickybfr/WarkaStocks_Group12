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

  it('PENDING, SUSPENDED, and REJECTED businesses cannot sign in and return distinct messages', async () => {
    const cases = [
      {
        status: 'PENDING' as const,
        email: 'pending@shop.et',
        message: 'Your business is waiting for approval',
      },
      {
        status: 'SUSPENDED' as const,
        email: 'suspended@shop.et',
        message: 'Your business has been suspended',
      },
      {
        status: 'REJECTED' as const,
        email: 'rejected@shop.et',
        message: 'Your business application was rejected',
      },
    ];

    for (const c of cases) {
      const biz = await createTestBusiness({ status: c.status });
      await createTestUser({
        businessId: biz.id,
        email: c.email,
        password: 'Password123!',
        role: 'BUSINESS_ADMIN',
      });

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: c.email, password: 'Password123!' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('BUSINESS_NOT_ACTIVE');
      expect(res.body.error.message).toBe(c.message);

      // Wrong password must NOT reveal business status
      const badPass = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: c.email, password: 'WrongPassword!' });
      expect(badPass.status).toBe(401);
      expect(badPass.body.error.message).toBe('Wrong email or password');
    }
  });

  it('register-business creates a PENDING business + owner, and rejects duplicate email with 409 DUPLICATE_EMAIL', async () => {
    const shortRes = await request(app).post('/api/v1/auth/register-business').send({
      businessName: 'Short Pass Shop',
      ownerName: 'Sara',
      email: 'sara@newshop.et',
      password: 'short',
    });
    expect(shortRes.status).toBe(400);
    expect(shortRes.body.error.code).toBe('VALIDATION_FAILED');

    const res = await request(app).post('/api/v1/auth/register-business').send({
      businessName: 'New Shop',
      ownerName: 'Sara',
      email: 'sara@newshop.et',
      password: 'StrongPassword123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.business.status).toBe('PENDING');
    expect(res.body.user.role).toBe('BUSINESS_ADMIN');
    expect(res.body.user.name).toBe('Sara');

    const dupRes = await request(app).post('/api/v1/auth/register-business').send({
      businessName: 'Another Shop',
      ownerName: 'Sara Two',
      email: 'sara@newshop.et',
      password: 'StrongPassword123!',
    });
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
});
