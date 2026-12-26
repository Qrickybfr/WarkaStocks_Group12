import { Router } from 'express';
import { prisma, withDbReadRetry } from '../db';

export function createHealthRouter(
  checkDb: () => Promise<unknown> = () => withDbReadRetry(() => prisma.$queryRaw`SELECT 1`)
) {
  const router = Router();

  router.get('/', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/live', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/ready', async (_req, res) => {
    try {
      await checkDb();
      res.status(200).json({
        status: 'ok',
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'error',
        timestamp: new Date().toISOString(),
      });
    }
  });

  return router;
}

export const healthRouter = createHealthRouter();

