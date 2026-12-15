import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import { businessIdParamsSchema, listBusinessesQuerySchema } from './schema';
import * as adminBusinessesService from './service';

export const adminBusinessesRouter = Router();

adminBusinessesRouter.use(requireAuth, requirePermission('admin:businesses'));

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

