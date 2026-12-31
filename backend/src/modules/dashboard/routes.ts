/**
 * @frontend GET /api/v1/dashboard/summary
 * - Page: `/dashboard`
 * - Roles: `BUSINESS_ADMIN` (full metrics), `STOREKEEPER` (stock-only metrics;
 *   sales/order keys are omitted). `SALES_REP` and `SUPER_ADMIN` receive `403 FORBIDDEN`.
 * - Query params:
 *   - `from` (optional): `YYYY-MM-DD` (Addis Ababa UTC+3 day) or ISO 8601 datetime with offset.
 *   - `to` (optional): `YYYY-MM-DD` (exclusive next Addis day) or ISO 8601 datetime with offset.
 *   - Omitting both returns all-time order figures; stock figures are always the current snapshot.
 * - Response type: `DashboardSummary` (`OwnerDashboardSummary | StockOnlyDashboardSummary`
 *   in `./contract`). Use `isOwnerSummary(data)` to narrow safely.
 * - Empty state: Returns `200` with `"0.00"` money strings and `0` counts (no `null`s).
 * - Errors:
 *   - `401 UNAUTHENTICATED`: redirect to login.
 *   - `403 FORBIDDEN`: hide dashboard or show access-denied notice.
 *   - `403 BUSINESS_NOT_ACTIVE`: show pending/suspended account screen.
 *   - `400 VALIDATION_FAILED`: show date-range error from `error.details`.
 * - Example:
 *   fetch(`${API_URL}/api/v1/dashboard/summary?from=2026-12-01&to=2026-12-20`,
 *         { credentials: 'include' })
 */

import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { withDbReadRetry } from '../../shared/db';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import { dashboardQuerySchema, type DashboardQuery } from './schema';
import { getNotifications, getSummary } from './service';

export const dashboardRouter = Router();

// FRONTEND: Responses are private business data; never cache in browser or proxy.
dashboardRouter.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

dashboardRouter.use(requireAuth);

dashboardRouter.get(
  '/summary',
  requirePermission('reports:stock'),
  validate({ query: dashboardQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await withDbReadRetry(() => getSummary(req.ctx!, req.query as DashboardQuery));
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

dashboardRouter.get(
  '/notifications',
  requirePermission('reports:stock'),
  async (req, res, next) => {
    try {
      res.status(200).json(await withDbReadRetry(() => getNotifications(req.ctx!)));
    } catch (err) {
      next(err);
    }
  }
);
