import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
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
        req.ctx!,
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
      const result = await templateService.getItemById(req.ctx!, req.params.id);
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
      const result = await templateService.createItem(req.ctx!, req.body);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

