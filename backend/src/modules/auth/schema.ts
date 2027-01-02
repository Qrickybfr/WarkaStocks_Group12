import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
  rememberDevice: z.boolean().optional(),
  /** The box chosen on the role page; accounts without this role are refused. */
  role: z.enum(['SUPER_ADMIN', 'BUSINESS_ADMIN', 'STOREKEEPER', 'SALES_REP']).optional(),
});

export const tradeLicenseFileSchema = z.object({
  name: z.string().trim().min(1),
  size: z.number().nonnegative(),
  type: z.string().trim().min(1),
});

export const passwordPolicySchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number')
  .regex(/[^A-Za-z0-9]/, 'Password must contain at least one symbol');

export const registerBusinessSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  workEmail: z.string().trim().email('Valid email is required'),
  countryCode: z.string().trim().min(1, 'Country code is required'),
  phoneNumber: z.string().trim().min(1, 'Phone number is required'),
  password: passwordPolicySchema,
  corporateRole: z.string().trim().min(1, 'Corporate role is required'),
  nationalId: z.string().trim().min(1, 'National ID is required'),
  legalCompanyName: z.string().trim().min(1, 'Legal company name is required'),
  companyWebsite: z.string().trim().optional(),
  registeredAddress: z.string().trim().min(1, 'Registered address is required'),
  city: z.string().trim().min(1, 'City is required'),
  country: z.string().trim().min(1, 'Country is required'),
  tradeLicenseNumber: z.string().trim().optional(),
  tradeLicenseExpiry: z.string().trim().optional(),
  tradeLicenseFile: tradeLicenseFileSchema.optional().nullable(),
  certifyAccuracy: z.literal(true, {
    message: 'You must certify accuracy',
  }),
  agreePolicies: z.literal(true, {
    message: 'You must agree to policies',
  }),
  digitalSignature: z.string().trim().min(1, 'Digital signature is required'),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordPolicySchema,
});

export const changeTempPasswordSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  currentTempPassword: z.string().min(1, 'Current temporary password is required'),
  newPassword: passwordPolicySchema,
});

export const switchRoleSchema = z.object({
  role: z.enum(['BUSINESS_ADMIN', 'STOREKEEPER', 'SALES_REP']),
});

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterBusinessInput = z.infer<typeof registerBusinessSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ChangeTempPasswordInput = z.infer<typeof changeTempPasswordSchema>;
export type SwitchRoleInput = z.infer<typeof switchRoleSchema>;
export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;
