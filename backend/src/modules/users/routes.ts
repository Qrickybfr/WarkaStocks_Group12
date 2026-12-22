import { Router } from 'express';
import { requireAuth } from '../../shared/auth';
import { tenantCtx } from '../../shared/context';
import { requirePermission } from '../../shared/permissions';
import { validate } from '../../shared/validate';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserRoleSchema,
  userIdParamsSchema,
} from './schema';
import * as usersService from './service';

export const usersRouter = Router();

usersRouter.use(requireAuth, requirePermission('users:manage'));

usersRouter.get(
  '/',
  validate({ query: listUsersQuerySchema }),
  async (req, res, next) => {
    try {
      const result = await usersService.listUsers(
        tenantCtx(req),
        req.query as Record<string, unknown>
      );
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

usersRouter.post(
  '/',
  validate({ body: createUserSchema }),
  async (req, res, next) => {
    try {
      const result = await usersService.createUser(tenantCtx(req), req.body);
      res.set('Cache-Control', 'no-store');
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

usersRouter.patch(
  '/:id',
  validate({ params: userIdParamsSchema, body: updateUserRoleSchema }),
  async (req, res, next) => {
    try {
      const result = await usersService.updateUserRole(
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

usersRouter.post(
  '/:id/deactivate',
  validate({ params: userIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await usersService.deactivateUser(tenantCtx(req), req.params.id);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

usersRouter.post(
  '/:id/reset-password',
  validate({ params: userIdParamsSchema }),
  async (req, res, next) => {
    try {
      const result = await usersService.resetUserPassword(tenantCtx(req), req.params.id);
      res.set('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);
