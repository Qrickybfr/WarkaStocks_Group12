import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL =
    process.env.TEST_DATABASE_URL ??
    'postgresql://warka:warka_dev_password@localhost:5433/warka_stocks_test?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value-at-least-32-chars';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value-at-least-32-chars';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

import { parseEnv } from '../src/config/env';
import { createErrorHandler } from '../src/shared/errors';
import { createProxySecretMiddleware, PROXY_SECRET_HEADER } from '../src/shared/http/proxySecret';
import { requestIdMiddleware } from '../src/shared/http/requestId';

const SECRET = 'a-very-long-proxy-secret-at-least-32-characters-ok';

function buildTestApp(secret?: string, trustProxy = 2) {
  const app = express();
  app.set('trust proxy', trustProxy);
  app.use(requestIdMiddleware);
  app.use(createProxySecretMiddleware(secret));
  app.get('/api/v1/health', (_req, res) => res.status(200).json({ status: 'ok' }));
  app.get('/api/v1/health/live', (_req, res) => res.status(200).json({ status: 'ok' }));
  app.get('/api/v1/health/ready', (_req, res) => res.status(200).json({ status: 'ok' }));
  app.get('/api/v1/echo-ip', (req, res) => res.status(200).json({ ip: req.ip }));
  app.use(createErrorHandler(true));
  return app;
}

describe('PROXY_SECRET enforcement and env validation', () => {
  it('fails startup validation when PROXY_SECRET is missing or too short in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5433/db',
        JWT_SECRET: 'prod-jwt-secret-value-at-least-32-chars',
        COOKIE_SECRET: 'prod-cookie-secret-value-at-least-32-chars',
        FRONTEND_ORIGIN: 'https://app.warka.et',
        PORT: '4000',
      })
    ).toThrow(/PROXY_SECRET/);

    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://user:pass@localhost:5433/db',
        JWT_SECRET: 'prod-jwt-secret-value-at-least-32-chars',
        COOKIE_SECRET: 'prod-cookie-secret-value-at-least-32-chars',
        PROXY_SECRET: 'short-secret',
        FRONTEND_ORIGIN: 'https://app.warka.et',
        PORT: '4000',
      })
    ).toThrow(/PROXY_SECRET/);
  });

  it('allows omitted PROXY_SECRET in development and test', () => {
    const devEnv = parseEnv({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql://user:pass@localhost:5433/db',
      JWT_SECRET: 'dev-jwt',
      COOKIE_SECRET: 'dev-cookie',
      FRONTEND_ORIGIN: 'http://localhost:3000',
      PORT: '4000',
    });
    expect(devEnv.PROXY_SECRET).toBeUndefined();
  });

  it('rejects direct calls without secret and wrong secret with 403, while allowing health checks', async () => {
    const app = buildTestApp(SECRET, 2);

    // Health checks remain accessible without the secret
    await request(app).get('/api/v1/health').expect(200);
    await request(app).get('/api/v1/health/live').expect(200);
    await request(app).get('/api/v1/health/ready').expect(200);

    // Direct call without secret (even with spoofed X-Forwarded-For) -> 403
    const directRes = await request(app)
      .get('/api/v1/echo-ip')
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.50');
    expect(directRes.status).toBe(403);
    expect(directRes.body.error.code).toBe('FORBIDDEN');
    expect(directRes.body.requestId).toBeTruthy();

    // Wrong secret -> 403
    const wrongRes = await request(app)
      .get('/api/v1/echo-ip')
      .set(PROXY_SECRET_HEADER, 'b-wrong-proxy-secret-at-least-32-characters-nope')
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.50, 10.0.0.9');
    expect(wrongRes.status).toBe(403);
    expect(wrongRes.body.error.code).toBe('FORBIDDEN');
  });

  it('allows requests with the correct secret and ignores spoofed left-most X-Forwarded-For', async () => {
    const app = buildTestApp(SECRET, 2);

    const res = await request(app)
      .get('/api/v1/echo-ip')
      .set(PROXY_SECRET_HEADER, SECRET)
      .set('X-Forwarded-For', '198.51.100.99, 203.0.113.50, 10.0.0.9');
    expect(res.status).toBe(200);
    expect(res.body.ip).toBe('203.0.113.50');
  });

  it('skips secret check when unconfigured (local development)', async () => {
    const app = buildTestApp(undefined, 0);
    const res = await request(app).get('/api/v1/echo-ip');
    expect(res.status).toBe(200);
  });
});
