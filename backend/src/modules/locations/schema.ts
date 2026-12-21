import { LocationType } from '@prisma/client';
import { z } from 'zod';

export const listLocationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const createLocationSchema = z.object({
  name: z.string().trim().min(1, 'Location name is required'),
  type: z.nativeEnum(LocationType),
  address: z.string().trim().optional(),
});

export type CreateLocationInput = z.infer<typeof createLocationSchema>;

export interface LocationDTO {
  id: string;
  name: string;
  type: LocationType;
  address: string | null;
  active: boolean;
  createdAt: string;
}
