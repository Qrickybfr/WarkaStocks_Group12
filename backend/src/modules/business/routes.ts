import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import { updateBusinessProfileSchema } from './schema';
import * as businessService from './service';

export const businessRouter = Router();

businessRouter.use(requireAuth, requirePermission('users:manage'));

businessRouter.get('/profile', async (req, res, next) => {
  try {
    const result = await businessService.getBusinessProfile(tenantCtx(req));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

businessRouter.patch(
  '/profile',
  validate({ body: updateBusinessProfileSchema }),
  async (req, res, next) => {
    try {
      const result = await businessService.updateBusinessProfile(tenantCtx(req), req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

