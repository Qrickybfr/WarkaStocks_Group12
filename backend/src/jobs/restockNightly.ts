import { prisma } from '../shared/db';
import { logger } from '../shared/http/logger';
import { runRestockNightlyForBusiness } from '../modules/restock/runs';

const CHECK_INTERVAL_MS = 5 * 60_000;

const addisClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Addis_Ababa',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

/** Calendar date (YYYY-MM-DD) and hour in Addis Ababa. */
export function addisDateAndHour(now: Date): { date: string; hour: number } {
  const parts = Object.fromEntries(
    addisClock.formatToParts(now).map((p) => [p.type, p.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

export interface NightlyResult {
  date: string;
  completed: number;
  failed: number;
}

/**
 * Runs the forecast for every active business that has no nightly run for
 * today's Addis Ababa date. One business failing does not stop the others.
 */
export async function runRestockNightly(
  now: Date = new Date(),
  signal?: AbortSignal
): Promise<NightlyResult> {
  const { date } = addisDateAndHour(now);
  const businesses = await prisma.business.findMany({
    where: { status: 'ACTIVE', restockRuns: { none: { nightlyDate: date } } },
    orderBy: { id: 'asc' },
    select: { id: true },
  });

  const result: NightlyResult = { date, completed: 0, failed: 0 };
  for (const { id } of businesses) {
    if (signal?.aborted) break;
    try {
      if (await runRestockNightlyForBusiness(id, date, now)) result.completed += 1;
    } catch (err) {
      result.failed += 1;
      logger.error({ err, businessId: id, date }, 'Nightly restock run failed for business');
    }
  }
  return result;
}

/**
 * Checks every few minutes whether tonight's run is due. Checking, rather than
 * sleeping until the hour, means a server that was down or asleep at that time
 * catches up when it is back, and failed businesses are retried.
 */
export function startRestockNightlyScheduler(hour: number): { stop: () => Promise<void> } {
  const controller = new AbortController();
  let doneDate: string | null = null;
  let current: Promise<void> | null = null;

  async function tick(): Promise<void> {
    const now = new Date();
    const local = addisDateAndHour(now);
    if (local.hour < hour || local.date === doneDate) return;
    try {
      const result = await runRestockNightly(now, controller.signal);
      if (controller.signal.aborted) return;
      if (result.failed === 0) doneDate = result.date;
      logger.info(result, 'Nightly restock run finished');
    } catch (err) {
      logger.error({ err }, 'Nightly restock run could not start');
    }
  }

  function trigger(): void {
    if (current) return;
    current = tick().finally(() => {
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
