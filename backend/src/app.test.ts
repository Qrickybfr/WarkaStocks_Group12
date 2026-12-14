import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';

vi.hoisted(() => {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgresql://warka:warka_dev_password@localhost:5432/warka_stocks?schema=public';
  process.env.JWT_SECRET = 'test-jwt-secret-value';
  process.env.COOKIE_SECRET = 'test-cookie-secret-value';
  process.env.FRONTEND_ORIGIN = 'http://localhost:5173';
  process.env.PORT = '4000';
});

vi.mock('./shared/db', () => ({
  prisma: {},
}));

import { app } from './app';

describe('GET /api/v1/health', () => {
  it('returns 200 ok with an ISO UTC timestamp', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(res.body.timestamp))).toBe(false);
  });
});

