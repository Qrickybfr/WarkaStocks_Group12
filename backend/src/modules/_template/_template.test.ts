/**
 * _template.test.ts — Supertest integration tests for this module against warka_test.
 * Every module test suite must cover: success, 403 FORBIDDEN, and cross-business 404 NOT_FOUND.
 */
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
  createTestUser,
  loginAs,
  truncateAllTables,
} from '../../../tests/helpers';
import { pool, prisma } from '../../shared/db';
import { errorHandler } from '../../shared/errors';
import { templateRouter } from './routes';

describe('_template module (warka_test)', () => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1/template', templateRouter);
  app.use(errorHandler);

  beforeEach(async () => {
    await truncateAllTables();
  });

  afterAll(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  it('creates and lists paginated items scoped to ctx.businessId and writes audit log', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const owner = await createTestUser({ businessId: biz.id, role: 'BUSINESS_ADMIN' });
    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: biz.id,
      userId: owner.id,
    });

    const createRes = await request(app)
      .post('/api/v1/template')
      .set('Cookie', cookieHeader)
      .send({ name: 'Phones' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.name).toBe('Phones');

    const listRes = await request(app).get('/api/v1/template').set('Cookie', cookieHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items).toHaveLength(1);
    expect(listRes.body.total).toBe(1);

    const audit = await prisma.auditLog.findFirst({
      where: { businessId: biz.id, entity: 'Category', entityId: createRes.body.id },
    });
    expect(audit).not.toBeNull();
  });

  it('returns 403 FORBIDDEN when SALES_REP calls products:write', async () => {
    const biz = await createTestBusiness({ status: 'ACTIVE' });
    const rep = await createTestUser({ businessId: biz.id, role: 'SALES_REP' });
    const { cookieHeader } = await loginAs('SALES_REP', {
      businessId: biz.id,
      userId: rep.id,
    });

    const res = await request(app)
      .post('/api/v1/template')
      .set('Cookie', cookieHeader)
      .send({ name: 'Blocked' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 404 NOT_FOUND when record belongs to another business', async () => {
    const bizA = await createTestBusiness({ status: 'ACTIVE' });
    const bizB = await createTestBusiness({ status: 'ACTIVE' });
    const ownerA = await createTestUser({ businessId: bizA.id, role: 'BUSINESS_ADMIN' });
    const catB = await createTestCategory(bizB.id, { name: 'Other Biz Cat' });

    const { cookieHeader } = await loginAs('BUSINESS_ADMIN', {
      businessId: bizA.id,
      userId: ownerA.id,
    });

    const res = await request(app)
      .get(`/api/v1/template/${catB.id}`)
      .set('Cookie', cookieHeader);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
