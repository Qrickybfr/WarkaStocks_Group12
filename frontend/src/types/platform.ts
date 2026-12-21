export type Role = "SUPER_ADMIN" | "BUSINESS_ADMIN" | "STOREKEEPER" | "SALES_REP";

export type BusinessStatus = "PENDING" | "ACTIVE" | "SUSPENDED";

export interface AuthSession {
  role: Role;
  realRole?: Role;
  realRoles?: Role[];
  userName?: string;
  locationId?: string | null;
  mustChangePassword?: boolean;
  business: {
    id?: string;
    name: string;
    status: BusinessStatus;
  } | null;
}

export type LocationType = "SHOWROOM" | "DEPOT";

export interface Business {
  id: string;
  name: string;
  status: BusinessStatus;
  phone?: string;
  address?: string;
  createdAt: string;
}

export interface User {
  id: string;
  businessId: string | null; // empty only for Super Admin
  locationId: string | null;
  name: string;
  email: string;
  role: Role;
  roles?: Role[];
  isActive: boolean;
  createdAt?: string;
}

export interface Location {
  id: string;
  name: string;
  type: LocationType;
  address?: string;
  phone?: string;
  isActive?: boolean;
}

export interface TradeLicenseFileMeta {
  name: string;
  size: number;
  type: string;
}

export interface BusinessRegistrationData {
  // Step 1: Owner Information
  firstName: string;
  lastName: string;
  workEmail: string;
  countryCode: string;
  phoneNumber: string;
  password: string;
  corporateRole: string;
  nationalId: string;

  // Step 2: Business & License
  legalCompanyName: string;
  companyWebsite?: string;
  registeredAddress: string;
  city: string;
  country: string;
  tradeLicenseNumber?: string;
  tradeLicenseExpiry?: string;
  tradeLicenseFile?: TradeLicenseFileMeta | null;

  // Step 3: Review & Attestation
  certifyAccuracy: boolean;
  agreePolicies: boolean;
  digitalSignature: string;
}

export type PasswordResetRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "COMPLETED"
  | "EXPIRED";

export interface PasswordResetRequest {
  id: string;
  requestCode: string;
  businessId: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  requestedAt: string;
  status: PasswordResetRequestStatus;
  reviewedAt?: string;
  expiresAt?: string;
  completedAt?: string;
  note?: string;
}
