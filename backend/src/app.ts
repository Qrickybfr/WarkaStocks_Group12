import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import {
  adminBusinessesRouter,
  adminDashboardRouter,
  adminPasswordResetRouter,
} from './modules/admin-businesses/routes';
import { aiImportRouter } from './modules/ai-import/routes';
import { authRouter } from './modules/auth/routes';
import { businessRouter, settingsRouter } from './modules/business/routes';
import { adminChatRouter, publicChatRouter } from './modules/chat/routes';
import { customersRouter } from './modules/customers/routes';
import { dashboardRouter } from './modules/dashboard/routes';
import { locationsRouter } from './modules/locations/routes';
import { ordersRouter } from './modules/orders/routes';
import { categoriesRouter, productsRouter } from './modules/products/routes';
import { purchaseOrdersRouter } from './modules/purchases/routes';
import { reportsRouter } from './modules/reports/routes';
import { restockRouter } from './modules/restock/routes';
import { stockRouter } from './modules/stock/routes';
import { suppliersRouter } from './modules/suppliers/routes';
import { usersRouter } from './modules/users/routes';
import { errorHandler, notFoundHandler } from './shared/errors';
import { healthRouter } from './shared/http/health';
import { httpLogger } from './shared/http/logger';
import { createProxySecretMiddleware } from './shared/http/proxySecret';
import {
  authRateLimiter,
  generalRateLimiter,
  resetRequestEmailLimiter,
  resetRequestIpLimiter,
} from './shared/http/rateLimit';
import { requestIdMiddleware } from './shared/http/requestId';

export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(requestIdMiddleware);
  app.use(httpLogger);
  app.use(helmet());
  app.use(createProxySecretMiddleware(env.PROXY_SECRET));
  app.use(
    cors({
      origin: env.FRONTEND_ORIGIN,
      credentials: true,
      exposedHeaders: ['Content-Disposition'],
    })
  );
  app.use('/api/v1/public/chat', publicChatRouter);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser(env.COOKIE_SECRET));
  app.use(generalRateLimiter);

  app.use('/api/v1/health', healthRouter);

  app.use('/api/v1/auth/login', authRateLimiter);
  app.use('/api/v1/auth/register-business', authRateLimiter);
  app.use('/api/v1/auth/change-password', authRateLimiter);
  app.use('/api/v1/auth/change-temp-password', authRateLimiter);
  app.use(
    '/api/v1/auth/password-reset-requests',
    resetRequestIpLimiter,
    resetRequestEmailLimiter
  );
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/admin/businesses', adminBusinessesRouter);
  app.use('/api/v1/admin/password-reset-requests', adminPasswordResetRouter);
  app.use('/api/v1/admin/chat', adminChatRouter);
  app.use('/api/v1/admin', adminDashboardRouter);
  app.use('/api/v1/business', businessRouter);
  app.use('/api/v1/settings', settingsRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/locations', locationsRouter);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/stock', stockRouter);
  app.use('/api/v1/customers', customersRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/suppliers', suppliersRouter);
  app.use('/api/v1/purchase-orders', purchaseOrdersRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/reports', reportsRouter);
  app.use('/api/v1/restock', restockRouter);
  app.use('/api/v1/ai/import', aiImportRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();
