import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import { updateBusinessProfileSchema, updateInventorySettingsSchema } from './schema';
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

export const settingsRouter = Router();

settingsRouter.use(requireAuth);

settingsRouter.get(
  '/inventory',
  requirePermission('products:write'),
  async (req, res, next) => {
    try {
      const result = await businessService.getInventorySettings(tenantCtx(req));
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

settingsRouter.patch(
  '/inventory',
  requirePermission('settings:manage'),
  validate({ body: updateInventorySettingsSchema }),
  async (req, res, next) => {
    try {
      const result = await businessService.updateInventorySettings(tenantCtx(req), req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);
