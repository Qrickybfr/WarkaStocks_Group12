import type { StockMovement } from "@/types/inventory";

export type StockRangeDays = 7 | 30 | 90;

export interface StockSeriesPoint {
  date: string; // YYYY-MM-DD in Africa/Addis_Ababa
  label: string; // e.g. "12 Dec"
  fullDate: string; // e.g. "12 Dec 2026"
  total: number;
  change: number;
}

const ADDIS_TIME_ZONE = "Africa/Addis_Ababa";

const keyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: ADDIS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const shortDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});

const fullDateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function toAddisDateKey(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return keyFormatter.format(new Date());
  }
  return keyFormatter.format(date);
}

function addDaysToKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const utcNoon = Date.UTC(y, m - 1, d, 12, 0, 0) + deltaDays * 86_400_000;
  return new Date(utcNoon).toISOString().slice(0, 10);
}

function formatShortLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return shortDateFormatter.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

function formatFullLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return fullDateFormatter.format(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)));
}

export function buildStockSeries(
  movements: StockMovement[],
  days: StockRangeDays,
  branchId: string,
): StockSeriesPoint[] {
  const filtered =
    branchId === "all"
      ? movements
      : movements.filter((m) => m.locationId === branchId);

  if (filtered.length === 0) {
    return [];
  }

  const todayKey = toAddisDateKey(new Date());
  const rangeStartKey = addDaysToKey(todayKey, -(days - 1));

  let firstMovementKey = todayKey;
  const dailyDelta = new Map<string, number>();

  for (const movement of filtered) {
    const dayKey = toAddisDateKey(movement.createdAt);
    if (dayKey < firstMovementKey) {
      firstMovementKey = dayKey;
    }
    dailyDelta.set(dayKey, (dailyDelta.get(dayKey) ?? 0) + movement.quantity);
  }

  const effectiveStartKey =
    firstMovementKey > rangeStartKey
      ? firstMovementKey > todayKey
        ? todayKey
        : firstMovementKey
      : rangeStartKey;

  let runningTotal = 0;
  for (const [dayKey, delta] of dailyDelta.entries()) {
    if (dayKey < effectiveStartKey) {
      runningTotal += delta;
    }
  }

  const series: StockSeriesPoint[] = [];
  let cursor = effectiveStartKey;

  while (cursor <= todayKey) {
    const change = dailyDelta.get(cursor) ?? 0;
    runningTotal += change;
    series.push({
      date: cursor,
      label: formatShortLabel(cursor),
      fullDate: formatFullLabel(cursor),
      total: runningTotal,
      change,
    });
    cursor = addDaysToKey(cursor, 1);
  }

  return series;
}

