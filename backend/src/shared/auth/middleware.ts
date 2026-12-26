import type { Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import '../context';
import { prisma, withDbReadRetry } from '../db';
import { AppError, ERROR_CODES } from '../errors';
import { SESSION_COOKIE_NAME, verifySession } from './session';

function isActiveRoleAllowed(
  primaryRole: Role,
  assignedRoles: Role[],
  activeRole: Role
): boolean {
  if (primaryRole === 'SUPER_ADMIN') {
    return activeRole === 'SUPER_ADMIN';
  }
  if (primaryRole === 'BUSINESS_ADMIN') {
    return (
      activeRole === 'BUSINESS_ADMIN' ||
      activeRole === 'STOREKEEPER' ||
      activeRole === 'SALES_REP'
    );
  }
  if (Array.isArray(assignedRoles) && assignedRoles.length > 0) {
    return assignedRoles.includes(activeRole);
  }
  return primaryRole === activeRole;
}

export function createRequireAuth(options?: {
  allowPending?: boolean;
  allowMustChangePassword?: boolean;
}) {
  return async function requireAuthMiddleware(
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const token = req.cookies?.[SESSION_COOKIE_NAME];
      if (typeof token !== 'string' || token.length === 0) {
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }

      let session;
      try {
        session = await verifySession(token);
      } catch (err) {
        const isExpired =
          err instanceof Error &&
          (err.name === 'JWTExpired' || (err as { code?: string }).code === 'ERR_JWT_EXPIRED');
        if (isExpired) {
          throw new AppError(ERROR_CODES.SESSION_EXPIRED, 401, 'Session expired');
        }
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid or expired session');
      }

      const user = await withDbReadRetry(() =>
        prisma.user.findUnique({
          where: { id: session.userId },
          select: {
            id: true,
            businessId: true,
            role: true,
            roles: true,
            active: true,
            mustChangePassword: true,
            sessionsValidAfter: true,
            business: {
              select: { status: true },
            },
          },
        })
      );

      if (!user || !user.active) {
        throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
      }

      if (user.sessionsValidAfter) {
        const minIat = Math.floor(user.sessionsValidAfter.getTime() / 1000);
        if (typeof session.iat !== 'number' || session.iat < minIat) {
          throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Session invalidated, please sign in again');
        }
      }

      if (user.mustChangePassword && !options?.allowMustChangePassword) {
        throw new AppError(
          ERROR_CODES.PASSWORD_CHANGE_REQUIRED,
          403,
          'You must change your temporary password before continuing'
        );
      }

      if (user.role !== 'SUPER_ADMIN') {
        const status = user.business?.status;
        const isPendingOrRejected = status === 'PENDING' || status === 'REJECTED';
        if (!user.businessId || (status !== 'ACTIVE' && !(options?.allowPending && isPendingOrRejected))) {
          throw new AppError(ERROR_CODES.BUSINESS_NOT_ACTIVE, 403, 'Business account is not active');
        }
      }

      if (!isActiveRoleAllowed(user.role, user.roles, session.role)) {
        throw new AppError(
          ERROR_CODES.UNAUTHENTICATED,
          401,
          'Session role is no longer valid'
        );
      }

      req.ctx = {
        businessId: user.businessId,
        userId: user.id,
        role: session.role,
      };

      next();
    } catch (err) {
      next(err);
    }
  };
}

export const requireAuth = createRequireAuth();

