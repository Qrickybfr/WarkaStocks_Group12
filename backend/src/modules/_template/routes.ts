/**
 * routes.ts — Express router for this module.
 * Routes only authenticate, check permissions, validate inputs, extract
 * tenantCtx(req), call service functions, and send HTTP responses. Never
 * import Prisma here.
 */
import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  createTemplateSchema,
  listTemplateQuerySchema,
  templateIdParamsSchema,
} from './schema';
import * as templateService from './service';

export const templateRouter = Router();

templateRouter.use(requireAuth);

templateRouter.get(
  '/',
  requirePermission('products:read'),
  validate({ query: listTemplateQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await templateService.listItems(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

templateRouter.get(
  '/:id',
  requirePermission('products:read'),
  validate({ params: templateIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await templateService.getItemById(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

templateRouter.post(
  '/',
  requirePermission('products:write'),
  validate({ body: createTemplateSchema }),
  async (req, res, next) => {
    try {
      const result = await templateService.createItem(tenantCtx(req), req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);
