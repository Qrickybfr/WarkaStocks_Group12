import { dateRangeQuerySchema, type DateRangeQuery } from '../reports/schema';

export const dashboardQuerySchema = dateRangeQuerySchema;
export type DashboardQuery = DateRangeQuery;
