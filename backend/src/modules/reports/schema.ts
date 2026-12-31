import { z } from 'zod';

/**
 * Single source of truth for order statuses counted as revenue / sales.
 * Change this constant in one line to adjust revenue recognition across
 * dashboard totals and default sales reports.
 */
export const REVENUE_STATUSES = ['COMPLETED'] as const;

/**
 * Single source of truth for whether stock summaries, stock reports, and
 * stock CSV exports exclude inactive products (including product-total
 * low-stock calculations). Set to `false` to include inactive products.
 */
export const ACTIVE_PRODUCTS_ONLY = true;

export const ORDER_STATUS_VALUES = [
  'PENDING',
  'CONFIRMED',
  'COMPLETED',
  'CANCELLED',
] as const;

export type RevenueStatus = (typeof REVENUE_STATUSES)[number];
export type OrderStatusValue = (typeof ORDER_STATUS_VALUES)[number];

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ADDIS_OFFSET_SUFFIX = '+03:00';
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isValidCalendarDate(raw: string): boolean {
  const match = DATE_ONLY_RE.exec(raw);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

const isoDatetimeSchema = z.string().datetime({ offset: true });

export const dateParamSchema = z
  .string()
  .refine(
    (value) => isValidCalendarDate(value) || isoDatetimeSchema.safeParse(value).success,
    'Must be YYYY-MM-DD (Addis Ababa day) or ISO 8601 datetime with offset'
  );

export interface DateRangeFilter {
  gte?: Date;
  lte?: Date;
  lt?: Date;
}

function parseStartBound(value: string): Date {
  if (DATE_ONLY_RE.test(value)) {
    return new Date(`${value}T00:00:00${ADDIS_OFFSET_SUFFIX}`);
  }
  return new Date(value);
}

function parseEndBound(value: string): { isExclusive: boolean; date: Date } {
  if (DATE_ONLY_RE.test(value)) {
    const startOfDay = new Date(`${value}T00:00:00${ADDIS_OFFSET_SUFFIX}`);
    return { isExclusive: true, date: new Date(startOfDay.getTime() + MS_PER_DAY) };
  }
  return { isExclusive: false, date: new Date(value) };
}

/**
 * Checks whether a validated (from, to) pair is chronologically valid.
 * Date-only `to` covers through the end of that Addis Ababa day (exclusive next-day start).
 */
export function isValidDateRange(from?: string, to?: string): boolean {
  if (!from || !to) {
    return true;
  }
  const fromDate = parseStartBound(from);
  const endBound = parseEndBound(to);
  return endBound.isExclusive
    ? fromDate.getTime() < endBound.date.getTime()
    : fromDate.getTime() <= endBound.date.getTime();
}

/**
 * Converts optional `from` / `to` query values into a Prisma DateTime filter.
 * Date-only values represent Addis Ababa (UTC+3) days; `to` uses an exclusive
 * next-day upper bound (`lt`) so last-second orders are never dropped.
 */
export function buildDateRangeFilter(
  from?: string,
  to?: string
): DateRangeFilter | undefined {
  if (!from && !to) {
    return undefined;
  }
  const filter: DateRangeFilter = {};
  if (from) {
    filter.gte = parseStartBound(from);
  }
  if (to) {
    const endBound = parseEndBound(to);
    if (endBound.isExclusive) {
      filter.lt = endBound.date;
    } else {
      filter.lte = endBound.date;
    }
  }
  return filter;
}

export const dateRangeQuerySchema = z
  .object({
    from: dateParamSchema.optional(),
    to: dateParamSchema.optional(),
  })
  .refine((data) => isValidDateRange(data.from, data.to), {
    message: 'from must be before or equal to to',
    path: ['from'],
  });

export const reportQuerySchema = z
  .object({
    from: dateParamSchema.optional(),
    to: dateParamSchema.optional(),
    locationId: z.string().trim().min(1).optional(),
    page: z.coerce.number().int().positive().optional(),
    pageSize: z.coerce.number().int().positive().max(100).optional(),
  })
  .refine((data) => isValidDateRange(data.from, data.to), {
    message: 'from must be before or equal to to',
    path: ['from'],
  });

export const salesReportQuerySchema = reportQuerySchema.and(
  z.object({
    status: z.enum(ORDER_STATUS_VALUES).optional(),
  })
);

export const purchaseReportQuerySchema = reportQuerySchema.and(
  z.object({
    status: z
      .enum(['DRAFT', 'ISSUED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'])
      .optional(),
    supplierId: z.string().trim().min(1).optional(),
  })
);

export const businessReportQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((n) => n === 7 || n === 30 || n === 90, {
      message: 'days must be 7, 30, or 90',
    })
    .optional(),
  locationId: z.string().trim().min(1).optional(),
});

export type DateRangeQuery = z.infer<typeof dateRangeQuerySchema>;
export type ReportQuery = z.infer<typeof reportQuerySchema>;
export type SalesReportQuery = z.infer<typeof salesReportQuerySchema>;
export type PurchaseReportQuery = z.infer<typeof purchaseReportQuerySchema>;
export type BusinessReportQuery = z.infer<typeof businessReportQuerySchema>;
