import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { tenantCtx } from './context';
import { AppError } from './errors';

describe('tenantCtx', () => {
  it('returns non-null businessId context for tenant users', () => {
    const req = {
      ctx: {
        userId: 'user-1',
        role: 'BUSINESS_ADMIN',
        businessId: 'biz-1',
      },
    } as Request;

    expect(tenantCtx(req)).toEqual({
      userId: 'user-1',
      role: 'BUSINESS_ADMIN',
      businessId: 'biz-1',
    });
  });

  it('throws FORBIDDEN when user is SUPER_ADMIN (businessId is null)', () => {
    const req = {
      ctx: {
        userId: 'super-1',
        role: 'SUPER_ADMIN',
        businessId: null,
      },
    } as Request;

    expect(() => tenantCtx(req)).toThrowError(AppError);
    try {
      tenantCtx(req);
    } catch (err) {
      expect((err as AppError).code).toBe('FORBIDDEN');
      expect((err as AppError).status).toBe(403);
    }
  });

  it('throws UNAUTHENTICATED when req.ctx is missing', () => {
    const req = {} as Request;

    expect(() => tenantCtx(req)).toThrowError(AppError);
    try {
      tenantCtx(req);
    } catch (err) {
      expect((err as AppError).code).toBe('UNAUTHENTICATED');
      expect((err as AppError).status).toBe(401);
    }
  });
});

