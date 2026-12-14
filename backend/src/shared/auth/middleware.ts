import type { NextFunction, Request, Response } from 'express';
import '../context';
import { prisma } from '../db';
import { AppError, ERROR_CODES } from '../errors';
import { SESSION_COOKIE_NAME, verifySession } from './session';

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof token !== 'string' || token.length === 0) {
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
    }

    let session;
    try {
      session = await verifySession(token);
    } catch {
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Invalid or expired session');
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        businessId: true,
        role: true,
        active: true,
        business: {
          select: { status: true },
        },
      },
    });

    if (!user || !user.active) {
      throw new AppError(ERROR_CODES.UNAUTHENTICATED, 401, 'Authentication required');
    }

    if (user.role !== 'SUPER_ADMIN') {
      if (!user.businessId || user.business?.status !== 'ACTIVE') {
        throw new AppError(ERROR_CODES.BUSINESS_NOT_ACTIVE, 403, 'Business account is not active');
      }
    }

    req.ctx = {
      businessId: user.businessId,
      userId: user.id,
      role: user.role,
    };

    next();
  } catch (err) {
    next(err);
  }
}

