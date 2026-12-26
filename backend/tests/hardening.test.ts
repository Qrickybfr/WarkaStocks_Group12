import express from 'express';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://warka:warka_dev_password@localhost:5433/warka_test?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value-at-least-32-chars';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

import { app } from '../src/app';
import { parseEnv } from '../src/config/env';
import { authRouter } from '../src/modules/auth/routes';
import { getSessionCookieOptions } from '../src/shared/auth';
import { pool, prisma } from '../src/shared/db';
import { createErrorHandler, notFoundHandler } from '../src/shared/errors';
import { createHealthRouter } from '../src/shared/http/health';
import { createAuthRateLimiter } from '../src/shared/http/rateLimit';
import { requestIdMiddleware } from '../src/shared/http/requestId';
import { truncateAllTables } from './helpers';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('hardening checks (warka_test)', () => {
  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('returns 429 RATE_LIMITED after login rate limit is exceeded', async () => {
    const limitedApp = express();
    limitedApp.use(requestIdMiddleware);
    limitedApp.use(express.json({ limit: '100kb' }));
    limitedApp.use(
      '/api/v1/auth/login',
      createAuthRateLimiter({ windowMs: 60_000, limit: 2, skipInTest: false })
    );
    limitedApp.use('/api/v1/auth', authRouter);
    limitedApp.use(createErrorHandler(false));

    for (let i = 0; i < 2; i++) {
      const res = await request(limitedApp)
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@demo.invalid', password: 'WrongPassword!' });
      expect(res.status).toBe(401);
    }

    const blockedRes = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@demo.invalid', password: 'WrongPassword!' });

    expect(blockedRes.status).toBe(429);
    expect(blockedRes.body.error.code).toBe('RATE_LIMITED');
    expect(blockedRes.body.requestId).toMatch(UUID_REGEX);
  });

  it('preserves valid UUID X-Request-Id, replaces invalid ones, and includes requestId in error body', async () => {
    const validUuid = '11111111-2222-4333-8444-555555555555';

    const validRes = await request(app)
      .get('/api/v1/unknown-route')
      .set('X-Request-Id', validUuid);

    expect(validRes.status).toBe(404);
    expect(validRes.headers['x-request-id']).toBe(validUuid);
    expect(validRes.body.requestId).toBe(validUuid);
    expect(validRes.body.error.code).toBe('NOT_FOUND');

    const invalidRes = await request(app)
      .get('/api/v1/unknown-route')
      .set('X-Request-Id', 'not-a-valid-uuid');

    expect(invalidRes.status).toBe(404);
    expect(invalidRes.headers['x-request-id']).toMatch(UUID_REGEX);
    expect(invalidRes.headers['x-request-id']).not.toBe('not-a-valid-uuid');
    expect(invalidRes.body.requestId).toBe(invalidRes.headers['x-request-id']);
  });

  it('/health/live returns 200 and /health/ready returns 200 on live DB and 503 when DB check fails', async () => {
    const liveRes = await request(app).get('/api/v1/health/live');
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.status).toBe('ok');

    const readyRes = await request(app).get('/api/v1/health/ready');
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.status).toBe('ok');

    const downApp = express();
    downApp.use(
      '/api/v1/health',
      createHealthRouter(async () => {
        throw new Error('DB connection failed');
      })
    );

    const downRes = await request(downApp).get('/api/v1/health/ready');
    expect(downRes.status).toBe(503);
    expect(downRes.body.status).toBe('error');
  });

  it('production error handler leaks no stack trace or internal error message', async () => {
    const prodApp = express();
    prodApp.use(requestIdMiddleware);
    prodApp.get('/boom', () => {
      throw new Error('SELECT passwordHash FROM "User" secret detail');
    });
    prodApp.use(notFoundHandler);
    prodApp.use(createErrorHandler(true));

    const res = await request(prodApp).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(res.body.error.message).toBe('An unexpected error occurred');
    expect(res.body.requestId).toMatch(UUID_REGEX);
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('stack');
  });

  it('sets Secure cookie flag in production mode and enforces 32-char secrets in production env', () => {
    expect(getSessionCookieOptions(true).secure).toBe(true);
    expect(getSessionCookieOptions(true).httpOnly).toBe(true);
    expect(getSessionCookieOptions(true).sameSite).toBe('lax');
    expect(getSessionCookieOptions(false).secure).toBe(false);

    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5433/db',
        JWT_SECRET: 'too-short',
        COOKIE_SECRET: 'too-short',
        FRONTEND_ORIGIN: 'https://app.warka.et',
        PORT: '4000',
      })
    ).toThrow(/Invalid environment variables/);
  });

  it('defaults TRUST_PROXY to 2 in production and 0 in development/test', () => {
    const prodEnv = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5433/db',
      JWT_SECRET: 'prod-jwt-secret-value-at-least-32-chars',
      COOKIE_SECRET: 'prod-cookie-secret-value-at-least-32-chars',
      PROXY_SECRET: 'prod-proxy-secret-value-at-least-32-chars',
      FRONTEND_ORIGIN: 'https://app.warka.et',
      PORT: '4000',
    });
    expect(prodEnv.TRUST_PROXY).toBe(2);

    const devEnv = parseEnv({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://user:pass@localhost:5433/db',
      JWT_SECRET: 'dev-secret',
      COOKIE_SECRET: 'dev-cookie-secret',
      FRONTEND_ORIGIN: 'http://localhost:3000',
      PORT: '4000',
    });
    expect(devEnv.TRUST_PROXY).toBe(0);

    const explicitEnv = parseEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@localhost:5433/db',
      JWT_SECRET: 'prod-jwt-secret-value-at-least-32-chars',
      COOKIE_SECRET: 'prod-cookie-secret-value-at-least-32-chars',
      PROXY_SECRET: 'prod-proxy-secret-value-at-least-32-chars',
      FRONTEND_ORIGIN: 'https://app.warka.et',
      PORT: '4000',
      TRUST_PROXY: '1',
    });
    expect(explicitEnv.TRUST_PROXY).toBe(1);
  });

  it('resolves req.ip correctly with trust proxy 2 (Vercel + Render) and ignores spoofed left-most X-Forwarded-For', async () => {
    const proxyApp = express();
    proxyApp.set('trust proxy', 2);
    proxyApp.use(
      '/limited',
      createAuthRateLimiter({ windowMs: 60_000, limit: 1, skipInTest: false }),
      (req, res) => {
        res.status(200).json({ ip: req.ip });
      }
    );

    // Format behind Vercel + Render: "<optional-client-spoof>, <real-client-ip>, <vercel-edge-ip>"
    // Socket peer is Render LB (hop 0). Trusting 2 hops returns <real-client-ip>.
    const first = await request(proxyApp)
      .get('/limited')
      .set('X-Forwarded-For', '198.51.100.1, 203.0.113.50, 10.0.0.9');
    expect(first.status).toBe(200);
    expect(first.body.ip).toBe('203.0.113.50');

    // Client tries to spoof a different left-most X-Forwarded-For IP: still rate-limited under 203.0.113.50
    const spoofed = await request(proxyApp)
      .get('/limited')
      .set('X-Forwarded-For', '192.0.2.99, 203.0.113.50, 10.0.0.9');
    expect(spoofed.status).toBe(429);
    expect(spoofed.body.error.code).toBe('RATE_LIMITED');

    // A genuinely different client IP behind the same proxies is NOT blocked
    const otherClient = await request(proxyApp)
      .get('/limited')
      .set('X-Forwarded-For', '198.51.100.2, 203.0.113.51, 10.0.0.9');
    expect(otherClient.status).toBe(200);
    expect(otherClient.body.ip).toBe('203.0.113.51');
  });
});

