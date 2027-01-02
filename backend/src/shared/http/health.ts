import { Router } from 'express';
import { env } from '../../config/env';
import { prisma, withDbReadRetry } from '../db';

export function createHealthRouter(
  checkDb: () => Promise<unknown> = () => withDbReadRetry(() => prisma.$queryRaw`SELECT 1`)
) {
  const router = Router();

  router.get('/', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      version: env.APP_VERSION,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/live', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      version: env.APP_VERSION,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/ready', async (_req, res) => {
    try {
      await checkDb();
      res.status(200).json({
        status: 'ok',
        version: env.APP_VERSION,
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'error',
        version: env.APP_VERSION,
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}

export const healthRouter = createHealthRouter();

