import type { Role } from "@/types/platform";

export type AssignableStaffRole = Extract<Role, "STOREKEEPER" | "SALES_REP">;
export type StaffAccountRole = Extract<
  Role,
  "BUSINESS_ADMIN" | "STOREKEEPER" | "SALES_REP"
>;

export interface StaffMember {
  id: string;
  businessId: string;
  fullName: string;
  jobTitle: string;
  email: string;
  phone?: string;
  role: StaffAccountRole;
  isActive: boolean;
  location: string;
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

export const ASSIGNABLE_LOCATIONS = [
  "Bole Main Warehouse",
  "Merkato Showroom",
  "Piassa Depot",
] as const;

export const INITIAL_STAFF_MEMBERS: StaffMember[] = [
  {
    id: "staff-1",
    businessId: "biz-addis-trading",
    fullName: "Dawit Bekele",
    jobTitle: "Principal System Admin",
    email: "dawit@addistrading.et",
    phone: "+251 91 122 3344",
    role: "BUSINESS_ADMIN",
    isActive: true,
    location: "All Locations",
  },
  {
    id: "staff-2",
    businessId: "biz-addis-trading",
    fullName: "Hana Alemu",
    jobTitle: "Warehouse Operations",
    email: "hana.alemu@addistrading.et",
    phone: "+251 91 345 7890",
    role: "STOREKEEPER",
    isActive: true,
    location: "Bole Main Warehouse",
  },
  {
    id: "staff-3",
    businessId: "biz-addis-trading",
    fullName: "Abel Tadesse",
    jobTitle: "Commercial & Sales",
    email: "abel.t@addistrading.et",
    phone: "+251 91 567 8910",
    role: "SALES_REP",
    isActive: true,
    location: "Merkato Showroom",
  },
  {
    id: "staff-4",
    businessId: "biz-addis-trading",
    fullName: "Meron Kebede",
    jobTitle: "Supply Control",
    email: "meron.k@addistrading.et",
    phone: "+251 91 678 1234",
    role: "STOREKEEPER",
    isActive: false,
    location: "Piassa Depot",
  },
];
