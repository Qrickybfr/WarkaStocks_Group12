export type Role = "SUPER_ADMIN" | "BUSINESS_ADMIN" | "STOREKEEPER" | "SALES_REP";

export type BusinessStatus = "PENDING" | "ACTIVE" | "SUSPENDED";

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
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
}

export interface Location {
  id: string;
  name: string;
  type: LocationType;
}
