import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { runIdempotent } from '../../shared/idempotency';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  createPurchaseOrderSchema,
  listPurchaseOrdersQuerySchema,
  poIdParamsSchema,
  receivePurchaseOrderSchema,
  updatePurchaseOrderSchema,
} from './schema';
import * as purchasesService from './service';

export const purchaseOrdersRouter = Router();

purchaseOrdersRouter.use(requireAuth);

purchaseOrdersRouter.post(
  '/',
  requirePermission('po:manage'),
  validate({ body: createPurchaseOrderSchema }),
  async (req, res, next) => {
    try {
      const result = await purchasesService.createPurchaseOrder(tenantCtx(req), req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

purchaseOrdersRouter.get(
  '/',
  requirePermission('po:read'),
  validate({ query: listPurchaseOrdersQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await purchasesService.listPurchaseOrders(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

purchaseOrdersRouter.get(
  '/:id',
  requirePermission('po:read'),
  validate({ params: poIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await purchasesService.getPurchaseOrderById(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

purchaseOrdersRouter.patch(
  '/:id',
  requirePermission('po:manage'),
  validate({ params: poIdParamsSchema, body: updatePurchaseOrderSchema }),
  async (req, res, next) => {
    try {
      const result = await purchasesService.updatePurchaseOrder(
        tenantCtx(req),
        req.params.id,
        req.body
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

purchaseOrdersRouter.post(
  '/:id/issue',
  requirePermission('po:manage'),
  validate({ params: poIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await purchasesService.issuePurchaseOrder(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

purchaseOrdersRouter.get(
  '/:id/deliveries',
  requirePermission('po:read'),
  validate({ params: poIdParamsSchema }),
  async (req, res, next) => {
    try {
      res.status(200).json(await purchasesService.listDeliveries(tenantCtx(req), req.params.id));
    } catch (err) {
      next(err);
    }
  }
);

purchaseOrdersRouter.post(
  '/:id/receive',
  requirePermission('po:receive'),
  validate({ params: poIdParamsSchema, body: receivePurchaseOrderSchema }),
  async (req, res, next) => {
    try {
      const ctx = tenantCtx(req);
      const key = req.header('Idempotency-Key')?.trim();
      if (!key) {
        throw new AppError(
          ERROR_CODES.VALIDATION_FAILED,
          400,
          'Idempotency-Key header is required',
          { 'Idempotency-Key': ['Header is required'] }
        );
      }

      const result = await runIdempotent(
        ctx,
        key,
        `POST /api/v1/purchase-orders/${req.params.id}/receive`,
        (tx) => purchasesService.receivePurchaseOrder(ctx, req.params.id, req.body, tx),
        { requestBody: req.body }
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

purchaseOrdersRouter.post(
  '/:id/cancel',
  requirePermission('po:manage'),
  validate({ params: poIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await purchasesService.cancelPurchaseOrder(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

