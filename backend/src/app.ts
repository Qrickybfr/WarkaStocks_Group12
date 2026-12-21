import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import pino from 'pino';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { authRouter } from './modules/auth/routes';
import { customersRouter } from './modules/customers/routes';
import { locationsRouter } from './modules/locations/routes';
import { ordersRouter } from './modules/orders/routes';
import { categoriesRouter, productsRouter } from './modules/products/routes';
import { purchaseOrdersRouter } from './modules/purchases/routes';
import { stockRouter } from './modules/stock/routes';
import { suppliersRouter } from './modules/suppliers/routes';
import { errorHandler, notFoundHandler } from './shared/errors';

const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : 'info',
});

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.FRONTEND_ORIGIN,
      credentials: true,
    })
  );
  app.use(express.json());
  app.use(cookieParser(env.COOKIE_SECRET));
  app.use(pinoHttp({ logger }));

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/locations', locationsRouter);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/categories', categoriesRouter);
  app.use('/api/v1/stock', stockRouter);
  app.use('/api/v1/customers', customersRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/suppliers', suppliersRouter);
  app.use('/api/v1/purchase-orders', purchaseOrdersRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

export const app = createApp();

