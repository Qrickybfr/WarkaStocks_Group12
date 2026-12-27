import { runRestockNightly } from '../jobs/restockNightly';
import { pool, prisma } from '../shared/db';

// One-off nightly run for an external scheduler (e.g. a Render Cron Job).
// Safe to repeat: businesses that already have tonight's run are skipped.
runRestockNightly()
  .then((result) => {
    console.log(
      `Nightly restock run for ${result.date}: ${result.completed} completed, ${result.failed} failed`
    );
    if (result.failed > 0) process.exitCode = 1;
  })
  .catch((err: unknown) => {
    console.error('Nightly restock run failed:', err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
