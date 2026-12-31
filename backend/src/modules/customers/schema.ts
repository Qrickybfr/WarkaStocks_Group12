import { z } from 'zod';

export const listCustomersQuerySchema = z.object({
  q: z.string().trim().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const customerIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createCustomerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  phone: z.string().trim().min(1, 'Phone is required'),
  email: z.string().trim().email('Valid email is required').optional(),
  address: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateCustomerSchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').optional(),
    phone: z.string().trim().min(1, 'Phone cannot be empty').optional(),
    email: z.string().trim().email('Valid email is required').nullable().optional(),
    address: z.string().trim().max(200).nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;

export interface CustomerDTO {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  /** Staff member who captured the customer; null for older records. */
  createdBy: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

