import { z } from 'zod';

export const listSuppliersQuerySchema = z.object({
  q: z.string().trim().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const supplierIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createSupplierSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  phone: z.string().trim().min(1, 'Phone is required'),
  email: z.string().trim().email('Valid email is required').optional(),
  address: z.string().trim().optional(),
  deliveryTimeDays: z.coerce.number().int().min(0).optional(),
  leadTimeDays: z.coerce.number().int().min(0).optional(),
});

export const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').optional(),
    phone: z.string().trim().min(1, 'Phone cannot be empty').optional(),
    email: z.string().trim().email('Valid email is required').nullable().optional(),
    address: z.string().trim().nullable().optional(),
    deliveryTimeDays: z.coerce.number().int().min(0).optional(),
    leadTimeDays: z.coerce.number().int().min(0).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided',
  });

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type UpdateSupplierInput = z.infer<typeof updateSupplierSchema>;

export interface SupplierDTO {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  deliveryTimeDays: number;
  leadTimeDays: number;
  createdAt: string;
  updatedAt: string;
}

