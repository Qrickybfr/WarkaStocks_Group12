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
