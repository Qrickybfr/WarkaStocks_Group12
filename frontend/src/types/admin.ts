import type { TradeLicenseFileMeta } from "@/types/platform";

export type ApprovalQueueStatus =
  | "AWAITING_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";

export interface BusinessApplicationRecord {
  id: string;
  applicationCode: string;
  submittedAt: string;
  submittedLabel: string;
  status: ApprovalQueueStatus;
  flagged?: boolean;
  firstName: string;
  lastName: string;
  workEmail: string;
  countryCode: string;
  phoneNumber: string;
  corporateRole: string;
  legalCompanyName: string;
  companyWebsite?: string;
  registeredAddress: string;
  city: string;
  postalCode?: string;
  country: string;
  tradeLicenseNumber?: string;
  tradeLicenseExpiry?: string;
  tradeLicenseFile?: TradeLicenseFileMeta | null;
  tradeLicenseUrl?: string | null;
  digitalSignature: string;
}

export function isPendingStatus(status: ApprovalQueueStatus): boolean {
  return status === "AWAITING_REVIEW";
}
