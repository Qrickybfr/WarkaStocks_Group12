import { Router } from 'express';
import {
  ACTIVITY_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  createRequireAuth,
  getSessionCookieOptions,
  requireAuth,
} from '../../shared/auth';
import { validate } from '../../shared/validate';
import {
  changePasswordSchema,
  changeTempPasswordSchema,
  loginSchema,
  passwordResetRequestSchema,
  registerBusinessSchema,
  switchRoleSchema,
} from './schema';
import * as authService from './service';

export const authRouter = Router();

authRouter.post('/login', validate({ body: loginSchema }), async (req, res, next) => {
  try {
    const result = await authService.login(null, req.body);
    res.cookie(SESSION_COOKIE_NAME, result.token, getSessionCookieOptions());
    res.status(200).json({
      user: result.user,
      role: result.role,
      business: result.business,
      permissions: result.permissions,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.clearCookie(ACTIVITY_COOKIE_NAME, { path: '/' });
  res.status(200).json({ ok: true });
});

authRouter.get(
  '/me',
  createRequireAuth({ allowPending: true, allowMustChangePassword: true }),
  async (req, res, next) => {
  try {
    const result = await authService.getMe(req.ctx!);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/register-business',
  validate({ body: registerBusinessSchema }),
  async (req, res, next) => {
    try {
      const result = await authService.registerBusiness(null, req.body);
      res.cookie(SESSION_COOKIE_NAME, result.token, getSessionCookieOptions());
      res.status(201).json({
        business: result.business,
        user: result.user,
        role: result.role,
        permissions: result.permissions,
        applicationCode: result.applicationCode,
        flagged: result.flagged,
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/change-password',
  createRequireAuth({ allowPending: true, allowMustChangePassword: true }),
  validate({ body: changePasswordSchema }),
  async (req, res, next) => {
    try {
      const result = await authService.changePassword(req.ctx!, req.body);
      res.cookie(SESSION_COOKIE_NAME, result.token, getSessionCookieOptions());
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/change-temp-password',
  validate({ body: changeTempPasswordSchema }),
  async (req, res, next) => {
    try {
      const result = await authService.changeTempPassword(null, req.body);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/switch-role',
  requireAuth,
  validate({ body: switchRoleSchema }),
  async (req, res, next) => {
    try {
      const result = await authService.switchRole(req.ctx!, req.body);
      res.cookie(SESSION_COOKIE_NAME, result.token, getSessionCookieOptions());
      res.status(200).json({
        user: result.user,
        role: result.role,
        business: result.business,
        permissions: result.permissions,
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/password-reset-requests',
  validate({ body: passwordResetRequestSchema }),
  async (req, res, next) => {
    try {
      const result = await authService.requestPasswordReset(req.body);
      res.status(202).json(result);
    } catch (err) {
      next(err);
    }
  }
);

