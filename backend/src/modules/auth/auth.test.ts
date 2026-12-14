import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://warka:warka_dev_password@localhost:5433/warka_stocks?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';

  return {
    userFindUnique: vi.fn(),
    userFindFirst: vi.fn(),
    auditCreate: vi.fn(),
    businessCreate: vi.fn(),
    userCreate: vi.fn(),
    productFindFirst: vi.fn(),
  };
});

vi.mock('../../shared/db', () => ({
  prisma: {
    user: {
      findUnique: mocks.userFindUnique,
      findFirst: mocks.userFindFirst,
    },
    auditLog: {
      create: mocks.auditCreate,
    },
    product: {
      findFirst: mocks.productFindFirst,
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        business: { create: mocks.businessCreate },
        user: { create: mocks.userCreate },
      })
    ),
  },
}));

import { loginAs } from '../../../tests/helpers/auth';
import { app } from '../../app';
import { hashPassword, requireAuth } from '../../shared/auth';
import { AppError, ERROR_CODES, errorHandler } from '../../shared/errors';
import { requirePermission } from '../../shared/permissions';

describe('auth module', () => {
  beforeEach(() => {
    mocks.userFindUnique.mockReset();
    mocks.userFindFirst.mockReset();
    mocks.auditCreate.mockReset();
    mocks.businessCreate.mockReset();
    mocks.userCreate.mockReset();
    mocks.productFindFirst.mockReset();
  });

  it('logs in with valid credentials, sets httpOnly cookie, and writes audit log', async () => {
    const passwordHash = await hashPassword('Password123!');
    mocks.userFindUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'owner@mida.et',
      name: 'Abebe',
      role: 'BUSINESS_ADMIN',
      businessId: 'biz-1',
      passwordHash,
      active: true,
      business: { id: 'biz-1', name: 'Mida Mobile', status: 'ACTIVE' },
    });
    mocks.auditCreate.mockResolvedValueOnce({});

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@mida.et', password: 'Password123!' });

    expect(res.status).toBe(200);
    expect(res.headers['set-cookie']?.[0]).toContain('warka_session=');
    expect(res.headers['set-cookie']?.[0]).toContain('HttpOnly');
    expect(res.body.role).toBe('BUSINESS_ADMIN');
    expect(res.body.business).toEqual({
      id: 'biz-1',
      name: 'Mida Mobile',
      status: 'ACTIVE',
    });
    expect(res.body.permissions).toContain('users:manage');
    expect(mocks.auditCreate).toHaveBeenCalledWith({
      data: {
        businessId: 'biz-1',
        userId: 'user-1',
        action: 'LOGIN',
        entity: 'User',
        entityId: 'user-1',
      },
    });
  });

  it('returns 401 UNAUTHENTICATED on wrong password', async () => {
    const passwordHash = await hashPassword('Password123!');
    mocks.userFindUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'owner@mida.et',
      name: 'Abebe',
      role: 'BUSINESS_ADMIN',
      businessId: 'biz-1',
      passwordHash,
      active: true,
      business: { id: 'biz-1', name: 'Mida Mobile', status: 'ACTIVE' },
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'owner@mida.et', password: 'WrongPassword!' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('refuses login for PENDING or SUSPENDED business', async () => {
    const passwordHash = await hashPassword('Password123!');

    for (const status of ['PENDING', 'SUSPENDED'] as const) {
      mocks.userFindUnique.mockResolvedValueOnce({
        id: 'user-2',
        email: 'owner@pending.et',
        name: 'Kebede',
        role: 'BUSINESS_ADMIN',
        businessId: 'biz-2',
        passwordHash,
        active: true,
        business: { id: 'biz-2', name: 'Pending Shop', status },
      });

      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'owner@pending.et', password: 'Password123!' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('BUSINESS_NOT_ACTIVE');
    }
  });

  it('registers a PENDING business and owner with password >= 10 chars', async () => {
    const shortRes = await request(app).post('/api/v1/auth/register-business').send({
      businessName: 'New Shop',
      name: 'Sara',
      email: 'sara@newshop.et',
      password: 'short',
    });
    expect(shortRes.status).toBe(400);
    expect(shortRes.body.error.code).toBe('VALIDATION_FAILED');

    const now = new Date('2026-12-14T12:00:00.000Z');
    mocks.businessCreate.mockResolvedValueOnce({
      id: 'biz-new',
      name: 'New Shop',
      status: 'PENDING',
      createdAt: now,
    });
    mocks.userCreate.mockResolvedValueOnce({
      id: 'user-new',
      email: 'sara@newshop.et',
      name: 'Sara',
      role: 'BUSINESS_ADMIN',
      businessId: 'biz-new',
    });

    const res = await request(app).post('/api/v1/auth/register-business').send({
      businessName: 'New Shop',
      name: 'Sara',
      email: 'sara@newshop.et',
      password: 'StrongPassword123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.business.status).toBe('PENDING');
    expect(res.body.user.role).toBe('BUSINESS_ADMIN');
  });

  it('returns user, role, business, and permissions on GET /api/v1/auth/me', async () => {
    const { cookieHeader } = await loginAs('STOREKEEPER', {
      businessId: 'biz-1',
      userId: 'user-sk',
    });

    mocks.userFindUnique.mockResolvedValueOnce({
      id: 'user-sk',
      businessId: 'biz-1',
      role: 'STOREKEEPER',
      active: true,
      business: { status: 'ACTIVE' },
    });
    mocks.userFindFirst.mockResolvedValueOnce({
      id: 'user-sk',
      email: 'store@mida.et',
      name: 'Dawit',
      role: 'STOREKEEPER',
      businessId: 'biz-1',
      business: { id: 'biz-1', name: 'Mida Mobile', status: 'ACTIVE' },
    });

    const res = await request(app).get('/api/v1/auth/me').set('Cookie', cookieHeader);

    expect(res.status).toBe(200);
    expect(res.body.role).toBe('STOREKEEPER');
    expect(res.body.permissions).toContain('stock:movements');
    expect(res.body.permissions).not.toContain('users:manage');
  });

  it('returns 403 FORBIDDEN when SALES_REP calls an owner-only route', async () => {
    const testApp = express();
    testApp.use(require('cookie-parser')());
    testApp.get(
      '/owner-only',
      requireAuth,
      requirePermission('users:manage'),
      (_req, res) => {
        res.json({ ok: true });
      }
    );
    testApp.use(errorHandler);

    const { cookieHeader } = await loginAs('SALES_REP', {
      businessId: 'biz-1',
      userId: 'user-sales',
    });

    mocks.userFindUnique.mockResolvedValueOnce({
      id: 'user-sales',
      businessId: 'biz-1',
      role: 'SALES_REP',
      active: true,
      business: { status: 'ACTIVE' },
    });

    const res = await request(testApp).get('/owner-only').set('Cookie', cookieHeader);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 404 NOT_FOUND when user from business A requests business B record', async () => {
    const testApp = express();
    testApp.use(require('cookie-parser')());
    testApp.get('/products/:id', requireAuth, async (req, res, next) => {
      try {
        const record = await mocks.productFindFirst({
          where: { id: req.params.id, businessId: req.ctx!.businessId },
        });
        if (!record) {
          throw new AppError(ERROR_CODES.NOT_FOUND, 404, 'Product not found');
        }
        res.json(record);
      } catch (err) {
        next(err);
      }
    });
    testApp.use(errorHandler);

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: 'biz-A',
      userId: 'user-A',
    });

    mocks.userFindUnique.mockResolvedValueOnce({
      id: 'user-A',
      businessId: 'biz-A',
      role: 'BUSINESS_ADMIN',
      active: true,
      business: { status: 'ACTIVE' },
    });
    mocks.productFindFirst.mockResolvedValueOnce(null);

    const res = await request(testApp)
      .get('/products/prod-from-biz-B')
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(mocks.productFindFirst).toHaveBeenCalledWith({
      where: { id: 'prod-from-biz-B', businessId: 'biz-A' },
    });
  });
});

