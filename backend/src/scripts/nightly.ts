import { env } from '../config/env';
import { runNightlyMaintenance } from '../jobs/nightly';
import { runRestockNightly } from '../jobs/restockNightly';
import { pool, prisma } from '../shared/db';
import { flushMonitoring, startMonitoring } from '../shared/monitoring';

// One run of all nightly jobs, for an external scheduler or after restoring a
// backup. Safe to repeat: finished work is skipped.
async function main(): Promise<void> {
  startMonitoring(env);
  const restock = await runRestockNightly();
  console.log(
    `Restock forecast for ${restock.date}: ${restock.completed} completed, ${restock.failed} failed`
  );
  const healthy = await runNightlyMaintenance();
  console.log(healthy ? 'Stock check and data deletion: no problems' : 'Problems found, see the log');
  if (restock.failed > 0 || !healthy) process.exitCode = 1;
}

main()
  .catch((err: unknown) => {
    console.error('Nightly jobs failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await flushMonitoring();
    await prisma.$disconnect();
    await pool.end();
  });
