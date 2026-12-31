import type { Role } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import './context';
import { errorHandler } from './errors';
import { PERMISSIONS, requirePermission } from './permissions';

function createTestApp(role?: Role) {
  const app = express();
  app.use((req, _res, next) => {
    if (role) {
      req.ctx = { businessId: role === 'SUPER_ADMIN' ? null : 'biz-1', userId: 'user-1', role };
    }
    next();
  });
  app.get('/admin', requirePermission('admin:businesses'), (_req, res) => {
    res.json({ ok: true });
  });
  app.post('/orders', requirePermission('orders:create'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

describe('requirePermission', () => {
  it('returns 401 UNAUTHENTICATED when req.ctx is missing', async () => {
    const res = await request(createTestApp()).get('/admin');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('allows SUPER_ADMIN for admin:businesses and denies BUSINESS_ADMIN', async () => {
    const okRes = await request(createTestApp('SUPER_ADMIN')).get('/admin');
    expect(okRes.status).toBe(200);

    const deniedRes = await request(createTestApp('BUSINESS_ADMIN')).get('/admin');
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.error.code).toBe('FORBIDDEN');
  });

  it('allows SALES_REP for orders:create and denies STOREKEEPER', async () => {
    const okRes = await request(createTestApp('SALES_REP')).post('/orders');
    expect(okRes.status).toBe(200);

    const deniedRes = await request(createTestApp('STOREKEEPER')).post('/orders');
    expect(deniedRes.status).toBe(403);
    expect(deniedRes.body.error.code).toBe('FORBIDDEN');
  });

  it('prints the full PERMISSIONS map and verifies SUPER_ADMIN has only admin:businesses', () => {
    console.log('PERMISSIONS:', PERMISSIONS);

    const expectedPermissions = [
      'products:read',
      'products:write',
      'stock:read',
      'stock:movements',
      'stock:adjust',
      'stock:import',
      'orders:create',
      'orders:read',
      'customers:read',
      'customers:write',
      'suppliers:manage',
      'po:manage',
      'po:read',
      'po:receive',
      'reports:read',
      'reports:stock',
      'users:manage',
      'settings:manage',
      'locations:read',
      'locations:write',
      'admin:businesses',
    ];

    expect(Object.keys(PERMISSIONS).sort()).toEqual(expectedPermissions.sort());

    const superAdminPermissions = Object.entries(PERMISSIONS)
      .filter(([, roles]) => (roles as readonly Role[]).includes('SUPER_ADMIN'))
      .map(([perm]) => perm);

    expect(superAdminPermissions).toEqual(['admin:businesses']);
  });
});

