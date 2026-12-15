import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import { createLocationSchema, listLocationsQuerySchema } from './schema';
import * as locationsService from './service';

export const locationsRouter = Router();

locationsRouter.use(requireAuth);

locationsRouter.get(
  '/',
  requirePermission('locations:read'),
  validate({ query: listLocationsQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await locationsService.listLocations(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

locationsRouter.post(
  '/',
  requirePermission('locations:write'),
  validate({ body: createLocationSchema }),
  async (req, res, next) => {
    try {
      const result = await locationsService.createLocation(tenantCtx(req), req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);
