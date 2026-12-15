import { BusinessStatus } from '@prisma/client';
import { z } from 'zod';

export const listBusinessesQuerySchema = z.object({
  status: z.nativeEnum(BusinessStatus).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const businessIdParamsSchema = z.object({
  id: z.string().min(1),
});

export interface AdminBusinessListItemDTO {
  id: string;
  name: string;
  status: BusinessStatus;
  createdAt: string;
  ownerName: string | null;
  ownerEmail: string | null;
}

export interface AdminBusinessDTO {
  id: string;
  name: string;
  status: BusinessStatus;
  createdAt: string;
}

