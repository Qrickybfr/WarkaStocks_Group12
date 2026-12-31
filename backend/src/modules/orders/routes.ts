import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { AppError, ERROR_CODES } from '../../shared/errors';
import { runIdempotent } from '../../shared/idempotency';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  createOrderSchema,
  listOrdersQuerySchema,
  orderIdParamsSchema,
  updateOrderSchema,
} from './schema';
import * as ordersService from './service';

export const ordersRouter = Router();

ordersRouter.use(requireAuth);

ordersRouter.post(
  '/',
  requirePermission('orders:create'),
  validate({ body: createOrderSchema }),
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

      const result = await runIdempotent(ctx, key, 'POST /api/v1/orders', (tx) =>
        ordersService.createOrder(ctx, req.body, tx),
        { requestBody: req.body }
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.get(
  '/',
  requirePermission('orders:read'),
  validate({ query: listOrdersQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await ordersService.listOrders(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.get(
  '/:id',
  requirePermission('orders:read'),
  validate({ params: orderIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await ordersService.getOrderById(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.patch(
  '/:id',
  requirePermission('orders:create'),
  validate({ params: orderIdParamsSchema, body: updateOrderSchema }),
  async (req, res, next) => {
    try {
      const result = await ordersService.updateOrder(tenantCtx(req), req.params.id, req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/:id/confirm',
  requirePermission('orders:create'),
  validate({ params: orderIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await ordersService.confirmOrder(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/:id/complete',
  requirePermission('orders:create'),
  validate({ params: orderIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await ordersService.completeOrder(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/:id/cancel',
  requirePermission('orders:create'),
  validate({ params: orderIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await ordersService.cancelOrder(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

