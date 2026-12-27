import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  approveSuggestionSchema,
  dismissSuggestionSchema,
  productIdParamsSchema,
} from './schema';
import * as restockRuns from './runs';
import * as restockService from './service';

export const restockRouter = Router();

restockRouter.use(requireAuth);

restockRouter.get('/suggestions', requirePermission('po:read'), async (req, res, next) => {
  try {
    const result = await restockService.getRestockSuggestions(tenantCtx(req));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

restockRouter.post('/runs', requirePermission('po:manage'), async (req, res, next) => {
  try {
    const result = await restockRuns.runRestockOnDemand(tenantCtx(req));
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

restockRouter.get('/runs/latest', requirePermission('po:read'), async (req, res, next) => {
  try {
    const result = await restockRuns.getLatestRestockRun(tenantCtx(req));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

restockRouter.get('/dismissals', requirePermission('po:read'), async (req, res, next) => {
  try {
    const result = await restockService.listDismissedRestockSuggestions(tenantCtx(req));
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

restockRouter.post(
  '/suggestions/:productId/dismiss',
  requirePermission('po:manage'),
  validate({ params: productIdParamsSchema, body: dismissSuggestionSchema }),
  async (req, res, next) => {
    try {
      const result = await restockService.dismissRestockSuggestion(
        tenantCtx(req),
        req.params.productId,
        req.body
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

restockRouter.delete(
  '/suggestions/:productId/dismiss',
  requirePermission('po:manage'),
  validate({ params: productIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await restockService.restoreRestockSuggestion(
        tenantCtx(req),
        req.params.productId
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

restockRouter.post(
  '/suggestions/:productId/approve',
  requirePermission('po:manage'),
  validate({ params: productIdParamsSchema, body: approveSuggestionSchema }),
  async (req, res, next) => {
    try {
      const result = await restockService.approveRestockSuggestion(
        tenantCtx(req),
        req.params.productId,
        req.body
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);
