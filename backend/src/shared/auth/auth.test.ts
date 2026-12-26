import cookieParser from 'cookie-parser';
import express from 'express';
import { SignJWT } from 'jose';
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
    findUnique: vi.fn(),
  };
});

vi.mock('../db', () => ({
  prisma: {
    user: {
      findUnique: mocks.findUnique,
    },
  },
  withDbReadRetry: <T>(op: () => Promise<T>) => op(),
}));

import { errorHandler } from '../errors';
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  hashPassword,
  requireAuth,
  signSession,
  verifyPassword,
  verifySession,
} from './index';

describe('auth', () => {
  beforeEach(() => {
    mocks.findUnique.mockReset();
  });

  it('hashes and verifies passwords with argon2id', async () => {
    const hash = await hashPassword('StrongPass123!');

    expect(hash).toContain('$argon2id$');
    await expect(verifyPassword(hash, 'StrongPass123!')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'WrongPass')).resolves.toBe(false);
  });

  it('signs and verifies JWT sessions and returns httpOnly cookie options', async () => {
    const token = await signSession({
      userId: 'user-1',
      businessId: 'biz-1',
      role: 'BUSINESS_ADMIN',
    });

    const verified = await verifySession(token);
    expect(verified).toMatchObject({
      userId: 'user-1',
      businessId: 'biz-1',
      role: 'BUSINESS_ADMIN',
    });
    expect(typeof verified.iat).toBe('number');

    const cookieOpts = getSessionCookieOptions();
    expect(cookieOpts.httpOnly).toBe(true);
    expect(cookieOpts.sameSite).toBe('lax');
    expect(cookieOpts.maxAge).toBe(12 * 60 * 60 * 1000);
  });

  it('requireAuth sets req.ctx for ACTIVE business users and SUPER_ADMIN, rejects non-ACTIVE businesses', async () => {
    const app = express();
    app.use(cookieParser());
    app.get('/protected', requireAuth, (req, res) => {
      res.json({ ctx: req.ctx });
    });
    app.use(errorHandler);

    // 1. Missing cookie -> 401
    const unauthRes = await request(app).get('/protected');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.error.code).toBe('UNAUTHENTICATED');

    // 2. Non-active business -> 403 BUSINESS_NOT_ACTIVE
    const pendingToken = await signSession({
      userId: 'user-pending',
      businessId: 'biz-pending',
      role: 'BUSINESS_ADMIN',
    });
    mocks.findUnique.mockResolvedValueOnce({
      id: 'user-pending',
      businessId: 'biz-pending',
      role: 'BUSINESS_ADMIN',
      active: true,
      business: { status: 'PENDING' },
    });
    const pendingRes = await request(app)
      .get('/protected')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${pendingToken}`);
    expect(pendingRes.status).toBe(403);
    expect(pendingRes.body.error.code).toBe('BUSINESS_NOT_ACTIVE');

    // 3. Active business -> 200 with req.ctx
    const activeToken = await signSession({
      userId: 'user-active',
      businessId: 'biz-active',
      role: 'STOREKEEPER',
    });
    mocks.findUnique.mockResolvedValueOnce({
      id: 'user-active',
      businessId: 'biz-active',
      role: 'STOREKEEPER',
      active: true,
      business: { status: 'ACTIVE' },
    });
    const activeRes = await request(app)
      .get('/protected')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${activeToken}`);
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.ctx).toEqual({
      businessId: 'biz-active',
      userId: 'user-active',
      role: 'STOREKEEPER',
    });

    // 4. SUPER_ADMIN without business -> 200 with req.ctx
    const adminToken = await signSession({
      userId: 'super-1',
      businessId: null,
      role: 'SUPER_ADMIN',
    });
    mocks.findUnique.mockResolvedValueOnce({
      id: 'super-1',
      businessId: null,
      role: 'SUPER_ADMIN',
      active: true,
      business: null,
    });
    const adminRes = await request(app)
      .get('/protected')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${adminToken}`);
    expect(adminRes.status).toBe(200);
    expect(adminRes.body.ctx).toEqual({
      businessId: null,
      userId: 'super-1',
      role: 'SUPER_ADMIN',
    });

    // 5. Expired JWT -> 401 SESSION_EXPIRED
    const expiredToken = await new SignJWT({ businessId: 'biz-1', role: 'BUSINESS_ADMIN' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(new TextEncoder().encode(process.env.JWT_SECRET));
    const expiredRes = await request(app)
      .get('/protected')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${expiredToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.error.code).toBe('SESSION_EXPIRED');
  });
});

