import type { Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { AppError, ERROR_CODES } from './errors';

const ALL_ROLES: readonly Role[] = ['SUPER_ADMIN', 'BUSINESS_ADMIN', 'STOREKEEPER', 'SALES_REP'];

export const PERMISSIONS = {
  'products:read': ALL_ROLES,
  'products:write': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'stock:read': ALL_ROLES,
  'stock:movements': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'stock:adjust': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'orders:create': ['BUSINESS_ADMIN', 'SALES_REP'],
  'orders:read': ['BUSINESS_ADMIN', 'SALES_REP'],
  'customers:write': ['BUSINESS_ADMIN', 'SALES_REP'],
  'po:manage': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'reports:read': ['BUSINESS_ADMIN'],
  'reports:stock': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'users:manage': ['BUSINESS_ADMIN'],
  'locations:read': ALL_ROLES,
  'locations:write': ['BUSINESS_ADMIN'],
  'admin:businesses': ['SUPER_ADMIN'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.ctx) {
      next(new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required'));
      return;
    }

    const allowedRoles: readonly Role[] = PERMISSIONS[permission];
    if (!allowedRoles.includes(req.ctx.role)) {
      next(
        new AppError(ERROR_CODES.FORBIDDEN, 403, 'You do not have permission to perform this action')
      );
      return;
    }

    next();
  };
}

