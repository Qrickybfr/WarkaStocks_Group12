import { z } from 'zod';

export const listUsersQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const userIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(10, 'Password must be at least 10 characters'),
  role: z.enum(['STOREKEEPER', 'SALES_REP']),
});

export const updateUserRoleSchema = z
  .object({
    name: z.string().trim().min(1, 'Name cannot be empty').optional(),
    role: z.enum(['STOREKEEPER', 'SALES_REP']).optional(),
  })
  .refine((obj) => obj.name !== undefined || obj.role !== undefined, {
    message: 'At least one of name or role must be provided',
  });

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export interface UserDTO {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  createdAt: string;
}
