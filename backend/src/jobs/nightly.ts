import { reportError } from '../shared/monitoring';
import { logger } from '../shared/http/logger';
import { purgeClosedBusinesses } from './purgeClosedBusinesses';
import { reconcileStock } from './reconcileStock';
import { addisDateAndHour } from './restockNightly';

const CHECK_INTERVAL_MS = 5 * 60_000;

/** The nightly checks besides the restock forecast. Returns whether all went well. */
export async function runNightlyMaintenance(
  now: Date = new Date(),
  signal?: AbortSignal
): Promise<boolean> {
  const mismatches = await reconcileStock();
  const purge = await purgeClosedBusinesses(now, signal);
  logger.info({ stockMismatches: mismatches.length, ...purge }, 'Nightly maintenance finished');
  if (mismatches.length > 0) {
    reportError(new Error(`Nightly stock check found ${mismatches.length} differences`));
  }
  if (purge.failed > 0) {
    reportError(new Error(`Could not delete the data of ${purge.failed} closed businesses`));
  }
  return mismatches.length === 0 && purge.failed === 0;
}

/** Runs the maintenance once per Addis Ababa day, and catches up after downtime. */
export function startNightlyMaintenance(hour: number): { stop: () => Promise<void> } {
  const controller = new AbortController();
  let doneDate: string | null = null;
  let current: Promise<void> | null = null;

  async function tick(): Promise<void> {
    const now = new Date();
    const local = addisDateAndHour(now);
    if (local.hour < hour || local.date === doneDate) return;
    try {
      await runNightlyMaintenance(now, controller.signal);
      doneDate = local.date;
    } catch (err) {
      logger.error({ err }, 'Nightly maintenance failed');
    }
  }

  function trigger(): void {
    current ??= tick().finally(() => {
      current = null;
    });
  }

  trigger();
  const timer = setInterval(trigger, CHECK_INTERVAL_MS);

  return {
    async stop() {
      clearInterval(timer);
      controller.abort();
      await current;
    },
  };
}
