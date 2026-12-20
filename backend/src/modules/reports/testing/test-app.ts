import type { Role } from '@prisma/client';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import { SESSION_COOKIE_NAME, signSession } from '../../../shared/auth';
import type { RequestContext } from '../../../shared/context';
import { errorHandler, notFoundHandler } from '../../../shared/errors';
import { dashboardRouter } from '../../dashboard/index';
import { reportsRouter } from '../index';

/**
 * Builds a minimal Express app mounting only M8 routers so M8 tests do not
 * depend on edits to `src/app.ts`.
 */
export function createM8TestApp(): Express {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

/**
 * Signs a valid session cookie for the given role and tenant user.
 */
export async function loginAs(
  role: Role,
  opts: { businessId?: string | null; userId: string }
): Promise<{ cookieHeader: string; ctx: RequestContext }> {
  const ctx: RequestContext = {
    businessId: role === 'SUPER_ADMIN' ? null : (opts.businessId ?? null),
    userId: opts.userId,
    role,
  };
  const token = await signSession(ctx);
  return {
    cookieHeader: `${SESSION_COOKIE_NAME}=${token}`,
    ctx,
  };
}
