import type { LocationType } from '@prisma/client';
import { z } from 'zod';

export const listLocationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export interface LocationDTO {
  id: string;
  name: string;
  type: LocationType;
  address: string | null;
  active: boolean;
}
