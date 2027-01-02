import type { Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { AppError, ERROR_CODES } from './errors';

const TENANT_ROLES: readonly Role[] = ['BUSINESS_ADMIN', 'STOREKEEPER', 'SALES_REP'];

export const PERMISSIONS = {
  'products:read': TENANT_ROLES,
  'products:write': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'stock:read': TENANT_ROLES,
  'stock:movements': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'stock:adjust': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'stock:import': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'orders:create': ['BUSINESS_ADMIN', 'SALES_REP'],
  'orders:read': ['BUSINESS_ADMIN', 'SALES_REP'],
  'customers:read': ['BUSINESS_ADMIN', 'SALES_REP'],
  'customers:write': ['BUSINESS_ADMIN', 'SALES_REP'],
  'suppliers:manage': ['BUSINESS_ADMIN'],
  'po:manage': ['BUSINESS_ADMIN'],
  'po:read': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'po:receive': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'reports:read': ['BUSINESS_ADMIN'],
  'reports:stock': ['BUSINESS_ADMIN', 'STOREKEEPER'],
  'users:manage': ['BUSINESS_ADMIN'],
  'settings:manage': ['BUSINESS_ADMIN'],
  'locations:read': TENANT_ROLES,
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

