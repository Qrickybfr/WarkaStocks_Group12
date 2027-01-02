import { ApplicationStatus, BusinessStatus, PasswordResetStatus } from '@prisma/client';
import { z } from 'zod';

export const listBusinessesQuerySchema = z.object({
  status: z.nativeEnum(BusinessStatus).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const businessIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const closeBusinessSchema = z.object({
  /** The business name, typed again, so that the wrong account is not closed. */
  confirmName: z.string().trim().min(1),
});

export type CloseBusinessInput = z.infer<typeof closeBusinessSchema>;

export interface BusinessApplicationDTO {
  id: string;
  businessId: string;
  applicationCode: string;
  submittedAt: string;
  status: ApplicationStatus;
  flagged: boolean;
  firstName: string;
  lastName: string;
  workEmail: string;
  countryCode: string;
  phoneNumber: string;
  corporateRole: string;
  legalCompanyName: string;
  companyWebsite: string | null;
  registeredAddress: string;
  city: string;
  country: string;
  tradeLicenseNumber: string | null;
  tradeLicenseExpiry: string | null;
  tradeLicenseFile: unknown | null;
  digitalSignature: string;
}

export interface AdminBusinessListItemDTO {
  id: string;
  name: string;
  status: BusinessStatus;
  phone: string | null;
  address: string | null;
  createdAt: string;
  /** When a closed account's data will be deleted; null while it is not closed. */
  deletionDate: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  application: BusinessApplicationDTO | null;
}

export interface AdminBusinessDTO {
  id: string;
  name: string;
  status: BusinessStatus;
  phone: string | null;
  address: string | null;
  createdAt: string;
  deletionDate: string | null;
}

export interface AdminDashboardDTO {
  counts: {
    totalBusinesses: number;
    pendingApplications: number;
    approvedBusinesses: number;
    suspendedBusinesses: number;
  };
  applications: BusinessApplicationDTO[];
  registrationsByDay: Array<{ date: string; count: number }>;
}

export const listPasswordResetQuerySchema = z.object({
  status: z.nativeEnum(PasswordResetStatus).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const resetRequestIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const rejectPasswordResetSchema = z.object({
  note: z.string().trim().max(500).optional(),
});

export type RejectPasswordResetInput = z.infer<typeof rejectPasswordResetSchema>;

export interface PasswordResetRequestDTO {
  id: string;
  requestCode: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  requestedAt: string;
  status: PasswordResetStatus;
  reviewedAt: string | null;
  expiresAt: string | null;
  completedAt: string | null;
  note: string | null;
}

