import { z } from 'zod';
import { dateRangeQuerySchema } from '../reports/schema';

export const dashboardQuerySchema = dateRangeQuerySchema.and(
  z.object({
    locationId: z.string().trim().min(1).optional(),
  })
);
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
