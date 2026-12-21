import { ApplicationStatus, BusinessStatus } from '@prisma/client';
import { z } from 'zod';

export const listBusinessesQuerySchema = z.object({
  status: z.nativeEnum(BusinessStatus).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(500).optional(),
});

export const businessIdParamsSchema = z.object({
  id: z.string().min(1),
});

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
  nationalId: string;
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

