export type ApplicationStatus = "PENDING" | "APPROVED" | "SUSPENDED";

export type TrendPeriod = "1M" | "3M" | "6M" | "1Y";

export interface AdminRegistrationRecord {
  id: string;
  applicationCode: string;
  initials: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  sector: string;
  registrationDate: string;
  status: ApplicationStatus;
}

export interface RegistrationTrendPoint {
  label: string;
  approved: number;
  prior: number;
}

export const ADMIN_TRENDS: Record<TrendPeriod, RegistrationTrendPoint[]> = {
  "1M": [],
  "3M": [],
  "6M": [],
  "1Y": [],
};

export const INITIAL_REGISTRATIONS: AdminRegistrationRecord[] = [];

export const BASE_TOTALS = {
  totalBusinesses: 0,
  pendingApplications: 0,
  approvedBusinesses: 0,
  suspendedBusinesses: 0,
} as const;
