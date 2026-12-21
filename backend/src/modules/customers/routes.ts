import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  createCustomerSchema,
  customerIdParamsSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from './schema';
import * as customersService from './service';

export const customersRouter = Router();

customersRouter.use(requireAuth);

customersRouter.get(
  '/',
  requirePermission('customers:read'),
  validate({ query: listCustomersQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await customersService.listCustomers(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

customersRouter.post(
  '/',
  requirePermission('customers:write'),
  validate({ body: createCustomerSchema }),
  async (req, res, next) => {
    try {
      const result = await customersService.createCustomer(tenantCtx(req), req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

customersRouter.get(
  '/:id',
  requirePermission('customers:read'),
  validate({ params: customerIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await customersService.getCustomerById(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

customersRouter.patch(
  '/:id',
  requirePermission('customers:write'),
  validate({ params: customerIdParamsSchema, body: updateCustomerSchema }),
  async (req, res, next) => {
    try {
      const result = await customersService.updateCustomer(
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

