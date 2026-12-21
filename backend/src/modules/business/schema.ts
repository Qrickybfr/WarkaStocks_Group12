import { z } from 'zod';

export const updateBusinessProfileSchema = z.object({
  name: z.string().trim().min(1, 'Business name is required'),
  phone: z.string().trim().nullable().optional(),
  address: z.string().trim().nullable().optional(),
});

export type UpdateBusinessProfileInput = z.infer<typeof updateBusinessProfileSchema>;

export interface BusinessProfileDTO {
  name: string;
  phone: string | null;
  address: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
}

