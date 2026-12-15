import { Router } from 'express';
import {
  SESSION_COOKIE_NAME,
  getSessionCookieOptions,
  requireAuth,
} from '../../shared/auth';
import { validate } from '../../shared/validate';
import { loginSchema, registerBusinessSchema } from './schema';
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
  const { httpOnly, sameSite, secure, path } = getSessionCookieOptions();
  res.clearCookie(SESSION_COOKIE_NAME, { httpOnly, sameSite, secure, path });
  res.status(200).json({ ok: true });
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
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
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

