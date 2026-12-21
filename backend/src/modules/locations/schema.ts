import { LocationType } from '@prisma/client';
import { z } from 'zod';

export const listLocationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const locationIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createLocationSchema = z.object({
  name: z.string().trim().min(1, 'Location name is required'),
  type: z.nativeEnum(LocationType),
  address: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  isActive: z.boolean().optional(),
});

export const updateLocationSchema = z
  .object({
    name: z.string().trim().min(1, 'Location name cannot be empty').optional(),
    type: z.nativeEnum(LocationType).optional(),
    address: z.string().trim().nullable().optional(),
    phone: z.string().trim().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

export type CreateLocationInput = z.infer<typeof createLocationSchema>;
export type UpdateLocationInput = z.infer<typeof updateLocationSchema>;

export interface LocationDTO {
  id: string;
  name: string;
  type: LocationType;
  address: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
}
