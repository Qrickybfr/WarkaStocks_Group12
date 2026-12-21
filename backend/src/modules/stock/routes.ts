import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { runIdempotent } from '../../shared/idempotency';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  adjustStockSchema,
  listMovementsQuerySchema,
  listStockQuerySchema,
  transferStockSchema,
} from './schema';
import * as stockService from './service';

export const stockRouter = Router();

stockRouter.use(requireAuth);

stockRouter.get(
  '/',
  requirePermission('stock:read'),
  validate({ query: listStockQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await stockService.listStock(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

stockRouter.get(
  '/movements',
  requirePermission('stock:movements'),
  validate({ query: listMovementsQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await stockService.listMovements(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

stockRouter.post(
  '/transfer',
  requirePermission('stock:movements'),
  validate({ body: transferStockSchema }),
  async (req, res, next) => {
    try {
      const ctx = tenantCtx(req);
      const idempotencyKey = req.header('Idempotency-Key') ?? undefined;
      const result = await runIdempotent(
        ctx,
        idempotencyKey,
        'POST /api/v1/stock/transfer',
        () => stockService.transferStock(ctx, req.body)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

stockRouter.post(
  '/adjust',
  requirePermission('stock:adjust'),
  validate({ body: adjustStockSchema }),
  async (req, res, next) => {
    try {
      const ctx = tenantCtx(req);
      const idempotencyKey = req.header('Idempotency-Key') ?? undefined;
      const result = await runIdempotent(
        ctx,
        idempotencyKey,
        'POST /api/v1/stock/adjust',
        () => stockService.adjustStock(ctx, req.body)
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

