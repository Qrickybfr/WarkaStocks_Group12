import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  businessIdParamsSchema,
  closeBusinessSchema,
  listBusinessesQuerySchema,
  listPasswordResetQuerySchema,
  rejectPasswordResetSchema,
  resetRequestIdParamsSchema,
} from './schema';
import * as adminBusinessesService from './service';

export const adminBusinessesRouter = Router();
export const adminDashboardRouter = Router();
export const adminPasswordResetRouter = Router();

adminBusinessesRouter.use(requireAuth, requirePermission('admin:businesses'));
adminDashboardRouter.use(requireAuth, requirePermission('admin:businesses'));
adminPasswordResetRouter.use(requireAuth, requirePermission('admin:businesses'));

adminPasswordResetRouter.get(
  '/',
  validate({ query: listPasswordResetQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await adminBusinessesService.listPasswordResetRequests(
        req.ctx!,
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminPasswordResetRouter.post(
  '/:id/approve',
  validate({ params: resetRequestIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await adminBusinessesService.approvePasswordResetRequest(
        req.ctx!,
        req.params.id
      );
      res.set('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminPasswordResetRouter.post(
  '/:id/reject',
  validate({ params: resetRequestIdParamsSchema, body: rejectPasswordResetSchema }),
  async (req, res, next) => {
    try {
      const result = await adminBusinessesService.rejectPasswordResetRequest(
        req.ctx!,
        req.params.id,
        req.body
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminDashboardRouter.get('/dashboard', async (req, res, next) => {
  try {
    const result = await adminBusinessesService.getAdminDashboard(req.ctx!);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

adminBusinessesRouter.get(
  '/',
  validate({ query: listBusinessesQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await adminBusinessesService.listBusinesses(
        req.ctx!,
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

adminBusinessesRouter.post(
  '/:id/close',
  validate({ params: businessIdParamsSchema, body: closeBusinessSchema }),
  async (req, res, next) => {
    try {
      const result = await adminBusinessesService.closeBusiness(req.ctx!, req.params.id, req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

for (const action of ['approve', 'reject', 'suspend', 'reactivate'] as const) {
  adminBusinessesRouter.post(
    `/:id/${action}`,
    validate({ params: businessIdParamsSchema }),
    async (req, res, next) => {
      try {
        const result = await adminBusinessesService.transitionBusinessStatus(
          req.ctx!,
          req.params.id,
          action
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    }
  );
}

