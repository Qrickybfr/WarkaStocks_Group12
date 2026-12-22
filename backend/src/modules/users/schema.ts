import { z } from 'zod';

const staffRoleEnum = z.enum(['STOREKEEPER', 'SALES_REP']);

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const userIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createUserSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required'),
    email: z.string().trim().email('Valid email is required'),
    role: staffRoleEnum.optional(),
    roles: z.array(staffRoleEnum).min(1, 'At least one role is required').optional(),
    locationId: z.string().trim().min(1).optional(),
  })
  .refine((obj) => obj.role !== undefined || (obj.roles !== undefined && obj.roles.length > 0), {
    message: 'Either role or roles must be provided',
  });

export const updateUserRoleSchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').optional(),
    role: staffRoleEnum.optional(),
    roles: z.array(staffRoleEnum).min(1, 'At least one role is required').optional(),
    isActive: z.boolean().optional(),
    locationId: z.string().trim().min(1).nullable().optional(),
  })
  .refine(
    (obj) =>
      obj.name !== undefined ||
      obj.role !== undefined ||
      obj.roles !== undefined ||
      obj.isActive !== undefined ||
      obj.locationId !== undefined,
    {
      message: 'At least one field must be provided',
    }
  );

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export interface UserDTO {
  id: string;
  businessId: string | null;
  locationId: string | null;
  name: string;
  email: string;
  role: string;
  roles: string[];
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}
