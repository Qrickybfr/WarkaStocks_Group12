// Who may open which page, and what each role sees in the menu.
// This file has no React or icon imports so that proxy.ts can use it too.
// Later it is replaced by (or synced with) the backend's permissions file.

import type { BusinessStatus, Role } from "@/types/platform";

export const ROLE_COOKIE = "warka_role"; // TEMPORARY: replaced by the real session
export const BUSINESS_STATUS_COOKIE = "warka_business_status"; // TEMPORARY: tracks approval until backend session
export const FORCE_PASSWORD_CHANGE_COOKIE = "warka_force_pw_change"; // TEMPORARY: enforces change-password after temp credential login

export const BUSINESS_STATUSES: BusinessStatus[] = [
  "PENDING",
  "ACTIVE",
  "SUSPENDED",
];

export function isBusinessStatus(
  value: string | undefined | null,
): value is BusinessStatus {
  return !!value && (BUSINESS_STATUSES as string[]).includes(value);
}

export const ROLES: Role[] = [
  "SUPER_ADMIN",
  "BUSINESS_ADMIN",
  "STOREKEEPER",
  "SALES_REP",
];

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  BUSINESS_ADMIN: "Business Owner",
  STOREKEEPER: "Storekeeper",
  SALES_REP: "Sales Representative",
};

// The first page each role sees after signing in.
export const ROLE_HOME: Record<Role, string> = {
  SUPER_ADMIN: "/admin/dashboard",
  BUSINESS_ADMIN: "/dashboard",
  STOREKEEPER: "/stock",
  SALES_REP: "/orders/new",
};

export function isRole(value: string | undefined | null): value is Role {
  return !!value && (ROLES as string[]).includes(value);
}

// ---- page access -------------------------------------------------------
// The longest matching prefix wins, so /stock/transfer can be stricter
// than /stock.
const ALL_STAFF: Role[] = ["BUSINESS_ADMIN", "STOREKEEPER", "SALES_REP"];

export const ROUTE_RULES: { prefix: string; roles: Role[] }[] = [
  { prefix: "/admin", roles: ["SUPER_ADMIN"] },
  { prefix: "/dashboard", roles: ["BUSINESS_ADMIN"] },
  { prefix: "/settings", roles: ["BUSINESS_ADMIN"] },
  { prefix: "/reports", roles: ["BUSINESS_ADMIN"] },
  { prefix: "/ai/import", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/ai/restock", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/products", roles: ALL_STAFF },
  { prefix: "/stock", roles: ALL_STAFF },
  { prefix: "/stock/transfer", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/stock/adjust", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/orders", roles: ["BUSINESS_ADMIN", "SALES_REP"] },
  { prefix: "/customers", roles: ["BUSINESS_ADMIN", "SALES_REP"] },
  { prefix: "/purchases", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
];

const PUBLIC_PATHS = [
  "/",
  "/features",
  "/how-it-works",
  "/about",
  "/contact",
  "/select-role",
  "/login",
  "/forgot-password",
  "/change-password",
  "/register-business",
  "/pending-approval",
  "/offline",
  "/forbidden",
];

export function isPublicPath(pathname: string) {
  return PUBLIC_PATHS.includes(pathname);
}

export function canAccess(role: Role, pathname: string) {
  const matches = ROUTE_RULES.filter(
    (r) => pathname === r.prefix || pathname.startsWith(r.prefix + "/"),
  );
  if (matches.length === 0) return false; // unknown page: deny
  const best = matches.sort((a, b) => b.prefix.length - a.prefix.length)[0];
  return best.roles.includes(role);
}

// ---- sidebar menu ------------------------------------------------------
export type NavIconName =
  | "dashboard"
  | "businesses"
  | "approvals"
  | "products"
  | "stock"
  | "orders"
  | "newSale"
  | "customers"
  | "purchases"
  | "restock"
  | "import"
  | "reports"
  | "settings";

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconName;
  roles: Role[];
  match?: string; // highlight the item for every page under this path
  bottom?: boolean; // shown at the bottom of the sidebar
}

export const NAV_ITEMS: NavItem[] = [
  // Super Admin
  { label: "Overview", href: "/admin/dashboard", icon: "dashboard", roles: ["SUPER_ADMIN"] },
  { label: "Businesses", href: "/admin/businesses", icon: "businesses", roles: ["SUPER_ADMIN"] },
  { label: "Approval Queue", href: "/admin/approvals", icon: "approvals", roles: ["SUPER_ADMIN"] },

  // Business Owner
  { label: "Dashboard", href: "/dashboard", icon: "dashboard", roles: ["BUSINESS_ADMIN"] },

  // Sales Representative
  { label: "New Sale", href: "/orders/new", icon: "newSale", roles: ["SALES_REP"] },

  { label: "Products", href: "/products", icon: "products", roles: ALL_STAFF },
  { label: "Stock", href: "/stock", icon: "stock", roles: ALL_STAFF },
  { label: "Orders", href: "/orders", icon: "orders", roles: ["BUSINESS_ADMIN", "SALES_REP"] },
  { label: "Customers", href: "/customers", icon: "customers", roles: ["BUSINESS_ADMIN", "SALES_REP"] },
  { label: "Purchasing", href: "/purchases", icon: "purchases", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { label: "Import from Photo", href: "/ai/import", icon: "import", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { label: "Restock", href: "/ai/restock", icon: "restock", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { label: "Reports", href: "/reports", icon: "reports", roles: ["BUSINESS_ADMIN"] },

  { label: "Settings", href: "/settings/business", match: "/settings", icon: "settings", roles: ["BUSINESS_ADMIN"], bottom: true },
];

export function getNav(role: Role) {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}
