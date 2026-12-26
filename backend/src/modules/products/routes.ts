import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { withDbReadRetry } from '../../shared/db';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  createCategorySchema,
  createProductSchema,
  listCategoriesQuerySchema,
  listProductsQuerySchema,
  productIdParamsSchema,
  updateProductSchema,
} from './schema';
import * as productsService from './service';

export const productsRouter = Router();
export const categoriesRouter = Router();

productsRouter.use(requireAuth);
categoriesRouter.use(requireAuth);

productsRouter.get(
  '/',
  requirePermission('products:read'),
  validate({ query: listProductsQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await withDbReadRetry(() =>
        productsService.listProducts(
          tenantCtx(req),
          req.query as Record<string, unknown>
        )
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

productsRouter.post(
  '/',
  requirePermission('products:write'),
  validate({ body: createProductSchema }),
  async (req, res, next) => {
    try {
      const result = await productsService.createProduct(tenantCtx(req), req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

productsRouter.patch(
  '/:id',
  requirePermission('products:write'),
  validate({ params: productIdParamsSchema, body: updateProductSchema }),
  async (req, res, next) => {
    try {
      const result = await productsService.updateProduct(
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

productsRouter.post(
  '/:id/deactivate',
  requirePermission('products:write'),
  validate({ params: productIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await productsService.deactivateProduct(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

categoriesRouter.get(
  '/',
  requirePermission('products:read'),
  validate({ query: listCategoriesQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await productsService.listCategories(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

categoriesRouter.post(
  '/',
  requirePermission('products:write'),
  validate({ body: createCategorySchema }),
  async (req, res, next) => {
    try {
      const result = await productsService.createCategory(tenantCtx(req), req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

