import cookieParser from 'cookie-parser';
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
    categoryFindMany: vi.fn(),
    categoryCount: vi.fn(),
    categoryFindFirst: vi.fn(),
  };
});

vi.mock('../../shared/db', () => ({
  prisma: {
    user: {
      findUnique: mocks.userFindUnique,
    },
    category: {
      findMany: mocks.categoryFindMany,
      count: mocks.categoryCount,
      findFirst: mocks.categoryFindFirst,
    },
  },
}));

import { loginAs } from '../../../tests/helpers/auth';
import { errorHandler } from '../../shared/errors';
import { templateRouter } from './routes';

describe('_template module', () => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1/template', templateRouter);
  app.use(errorHandler);

  beforeEach(() => {
    mocks.userFindUnique.mockReset();
    mocks.categoryFindMany.mockReset();
    mocks.categoryCount.mockReset();
    mocks.categoryFindFirst.mockReset();
  });

  it('lists paginated items scoped to ctx.businessId', async () => {
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: 'biz-1',
      userId: 'user-1',
    });

    mocks.userFindUnique.mockResolvedValueOnce({
      id: 'user-1',
      businessId: 'biz-1',
      role: 'BUSINESS_ADMIN',
      active: true,
      business: { status: 'ACTIVE' },
    });
    mocks.categoryFindMany.mockResolvedValueOnce([
      { id: 'cat-1', name: 'Phones', createdAt: new Date('2026-12-14T10:00:00.000Z') },
    ]);
    mocks.categoryCount.mockResolvedValueOnce(1);

    const res = await request(app)
      .get('/api/v1/template')
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      items: [{ id: 'cat-1', name: 'Phones', createdAt: '2026-12-14T10:00:00.000Z' }],
      page: 1,
      pageSize: 20,
      total: 1,
    });
  });

  it('returns 404 when record belongs to another business', async () => {
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: 'biz-1',
      userId: 'user-1',
    });

    mocks.userFindUnique.mockResolvedValueOnce({
      id: 'user-1',
      businessId: 'biz-1',
      role: 'BUSINESS_ADMIN',
      active: true,
      business: { status: 'ACTIVE' },
    });
    mocks.categoryFindFirst.mockResolvedValueOnce(null);

    const res = await request(app)
      .get('/api/v1/template/other-biz-id')
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

