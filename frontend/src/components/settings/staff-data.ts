import type { Role } from "@/types/platform";

export type AssignableStaffRole = Extract<Role, "STOREKEEPER" | "SALES_REP">;
export type StaffAccountRole = Extract<
  Role,
  "BUSINESS_ADMIN" | "STOREKEEPER" | "SALES_REP"
>;

export interface StaffMember {
  id: string;
  businessId: string;
  locationId: string | null;
  fullName: string;
  jobTitle: string;
  email: string;
  phone?: string;
  role: StaffAccountRole;
  isActive: boolean;
  location: string;
  createdAt?: string;
}

export const WORKSPACE_SEAT_LIMIT = 10;

export const STAFF_ROLE_META: Record<
  StaffAccountRole,
  { label: string; shortLabel: string; description: string }
> = {
  BUSINESS_ADMIN: {
    label: "Owner",
    shortLabel: "Owner",
    description:
      "Full workspace administration, financial reports, business profile, and team access.",
  },
  STOREKEEPER: {
    label: "Storekeeper",
    shortLabel: "Storekeeper",
    description:
      "Manage inventory, receive stock, handle POs, warehouse allocations, and inter-warehouse transfer orders.",
  },
  SALES_REP: {
    label: "Sales Representative",
    shortLabel: "Sales Representative",
    description:
      "Create and manage customer sales orders, view product availability, and update customer records.",
  },
};

export const ASSIGNABLE_LOCATIONS: string[] = [];

export const INITIAL_STAFF_MEMBERS: StaffMember[] = [];
