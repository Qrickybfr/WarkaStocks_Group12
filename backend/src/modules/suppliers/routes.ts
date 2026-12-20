import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  supplierIdParamsSchema,
  updateSupplierSchema,
} from './schema';
import * as suppliersService from './service';

export const suppliersRouter = Router();

suppliersRouter.use(requireAuth, requirePermission('suppliers:manage'));

suppliersRouter.get(
  '/',
  validate({ query: listSuppliersQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await suppliersService.listSuppliers(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

suppliersRouter.post(
  '/',
  validate({ body: createSupplierSchema }),
  async (req, res, next) => {
    try {
      const result = await suppliersService.createSupplier(tenantCtx(req), req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

suppliersRouter.get(
  '/:id',
  validate({ params: supplierIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await suppliersService.getSupplierById(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

suppliersRouter.patch(
  '/:id',
  validate({ params: supplierIdParamsSchema, body: updateSupplierSchema }),
  async (req, res, next) => {
    try {
      const result = await suppliersService.updateSupplier(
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

