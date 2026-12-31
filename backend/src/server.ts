import { app } from './app';
import { env } from './config/env';
import { startRestockNightlyScheduler } from './jobs/restockNightly';
import { pool, prisma } from './shared/db';
import { logger } from './shared/http/logger';

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'Warka Stocks API listening');
});

// Proxies reuse idle connections for up to a minute. With Node's 5 seconds, a
// request sent on a connection that is just closing would be lost.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

const restockScheduler = env.RESTOCK_NIGHTLY_ENABLED
  ? startRestockNightlyScheduler(env.RESTOCK_NIGHTLY_HOUR)
  : null;

let shuttingDown = false;

function shutdown(signal: string): void {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info({ signal }, 'Shutting down gracefully');

  const forceTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out after 10s, forcing exit');
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  server.close(async (err) => {
    if (err) {
      logger.error({ err }, 'Error closing HTTP server');
      process.exit(1);
    }

    try {
      await restockScheduler?.stop();
      await prisma.$disconnect();
      await pool.end();
      clearTimeout(forceTimer);
      process.exit(0);
    } catch (dbErr) {
      logger.error({ err: dbErr }, 'Error closing database connections');
      process.exit(1);
    }
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled rejection');
  process.exit(1);
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught exception');
  process.exit(1);
});
