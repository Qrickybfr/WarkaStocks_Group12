import { z } from "zod";

export const passwordPolicySchema = z
  .string()
  .min(10, "Password must be at least 10 characters")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must include at least one symbol");

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email address is required")
    .email("Enter a valid email address"),
  password: z
    .string()
    .min(1, "Password is required")
    .min(6, "Password must be at least 6 characters"),
  rememberDevice: z.boolean(),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Registered business email is required")
    .email("Enter a valid email address"),
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const changePasswordSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, "Email address is required")
      .email("Enter a valid email address"),
    currentTempPassword: z
      .string()
      .min(1, "Current temporary password is required"),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "New password and confirmation do not match",
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

export const ownerInfoSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required"),
  lastName: z.string().trim().min(1, "Last name is required"),
  workEmail: z
    .string()
    .trim()
    .min(1, "Work email is required")
    .email("Enter a valid corporate email address"),
  countryCode: z.string().min(1, "Country code is required"),
  phoneNumber: z
    .string()
    .trim()
    .min(7, "Enter a valid phone number")
    .regex(/^[0-9()\-\s+]+$/, "Enter a valid phone number"),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters"),
  corporateRole: z.string().min(1, "Corporate role / title is required"),
  nationalId: z
    .string()
    .trim()
    .min(4, "Government / National ID number is required"),
});

export type OwnerInfoValues = z.infer<typeof ownerInfoSchema>;

export const businessLicenseSchema = z.object({
  legalCompanyName: z
    .string()
    .trim()
    .min(2, "Legal company name is required"),
  companyWebsite: z
    .string()
    .trim()
    .refine(
      (val) => val === "" || /^https?:\/\/.+\..+/i.test(val),
      "Enter a valid URL starting with https:// or http://",
    ),
  registeredAddress: z
    .string()
    .trim()
    .min(4, "Registered business address is required"),
  city: z.string().trim().min(1, "City is required"),
  postalCode: z.string().trim().min(2, "Postal code is required"),
  country: z.string().min(1, "Country is required"),
  tradeLicenseNumber: z.string().trim(),
  tradeLicenseExpiry: z.string().trim(),
});

export type BusinessLicenseValues = z.infer<typeof businessLicenseSchema>;

export const reviewAttestationSchema = z.object({
  certifyAccuracy: z.boolean().refine((val) => val === true, {
    message: "Please certify that the submitted corporate information is accurate",
  }),
  agreePolicies: z.boolean().refine((val) => val === true, {
    message: "Please agree to the Terms of Service, Acceptable Use Policy, and DPA",
  }),
  digitalSignature: z
    .string()
    .trim()
    .min(2, "Please type your full name as a digital signature"),
});

export type ReviewAttestationValues = z.infer<typeof reviewAttestationSchema>;
