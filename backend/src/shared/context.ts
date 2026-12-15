import type { Role } from '@prisma/client';
import type { Request } from 'express';
import { AppError, ERROR_CODES } from './errors';

export interface Ctx {
  businessId: string | null;
  userId: string;
  role: Role;
}

export type RequestContext = Ctx;

export interface TenantCtx {
  businessId: string;
  userId: string;
  role: Role;
}

export function tenantCtx(req: Request): TenantCtx {
  if (!req.ctx) {
    throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
  }

  if (!req.ctx.businessId) {
    throw new AppError(
      ERROR_CODES.FORBIDDEN,
      403,
      'Tenant business context is required'
    );
  }

  return {
    businessId: req.ctx.businessId,
    userId: req.ctx.userId,
    role: req.ctx.role,
  };
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      ctx?: Ctx;
    }
  }
}
