// Who may open which page, and what each role sees in the menu.
// This file has no React or icon imports so that proxy.ts can use it too.

import type { BusinessStatus, Role } from "@/types/platform";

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
export const ROUTE_RULES: { prefix: string; roles: Role[] }[] = [
  { prefix: "/admin", roles: ["SUPER_ADMIN"] },
  { prefix: "/dashboard", roles: ["BUSINESS_ADMIN"] },
  { prefix: "/settings", roles: ["BUSINESS_ADMIN"] },
  { prefix: "/products", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/customers", roles: ["BUSINESS_ADMIN", "SALES_REP"] },
  { prefix: "/stock", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/stock/transfer", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/stock/adjust", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/stock/movements", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/purchases", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/purchases/new", roles: ["BUSINESS_ADMIN"] },
  { prefix: "/ai/import", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/ai/restock", roles: ["BUSINESS_ADMIN"] },
  { prefix: "/orders", roles: ["BUSINESS_ADMIN", "SALES_REP"] },
  { prefix: "/orders/new", roles: ["SALES_REP"] },
  { prefix: "/reports", roles: ["BUSINESS_ADMIN", "STOREKEEPER"] },
  { prefix: "/reports/overview", roles: ["BUSINESS_ADMIN"] },
];

const PUBLIC_PATHS = [
  "/",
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
  | "transfer"
  | "adjust"
  | "orders"
  | "newSale"
  | "customers"
  | "purchases"
  | "restock"
  | "import"
  | "messages"
  | "resets"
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
  { label: "Password Resets", href: "/admin/password-resets", icon: "resets", roles: ["SUPER_ADMIN"] },
  { label: "Messages", href: "/admin/messages", icon: "messages", roles: ["SUPER_ADMIN"] },

  // Business Owner
  { label: "Dashboard", href: "/dashboard", icon: "dashboard", roles: ["BUSINESS_ADMIN"] },
  { label: "Products", href: "/products", icon: "products", roles: ["BUSINESS_ADMIN"] },
  { label: "Stock", href: "/stock", icon: "stock", roles: ["BUSINESS_ADMIN"] },
  { label: "Customers", href: "/customers", icon: "customers", roles: ["BUSINESS_ADMIN"] },
  { label: "Orders", href: "/orders", icon: "orders", roles: ["BUSINESS_ADMIN"] },
  { label: "Purchasing", href: "/purchases", icon: "purchases", roles: ["BUSINESS_ADMIN"] },
  { label: "Import Stock", href: "/ai/import", icon: "import", roles: ["BUSINESS_ADMIN"] },
  { label: "Restock", href: "/ai/restock", icon: "restock", roles: ["BUSINESS_ADMIN"] },
  { label: "Reports", href: "/reports/overview", icon: "reports", roles: ["BUSINESS_ADMIN"] },
  { label: "Settings", href: "/settings/business", match: "/settings", icon: "settings", roles: ["BUSINESS_ADMIN"], bottom: true },

  // Storekeeper
  { label: "Products", href: "/products", icon: "products", roles: ["STOREKEEPER"] },
  { label: "Stock", href: "/stock", icon: "stock", roles: ["STOREKEEPER"] },
  { label: "Transfer", href: "/stock/transfer", icon: "transfer", roles: ["STOREKEEPER"] },
  { label: "Purchasing", href: "/purchases", icon: "purchases", roles: ["STOREKEEPER"] },
  { label: "Import Stock", href: "/ai/import", icon: "import", roles: ["STOREKEEPER"] },
  { label: "Stock Report", href: "/reports?view=stock", icon: "reports", roles: ["STOREKEEPER"] },

  // Sales Representative
  { label: "New Sale", href: "/orders/new", icon: "newSale", roles: ["SALES_REP"] },
  { label: "Orders", href: "/orders", icon: "orders", roles: ["SALES_REP"] },
  { label: "Customers", href: "/customers", icon: "customers", roles: ["SALES_REP"] },
];

export function getNav(role: Role) {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function canSwitchActiveRole(
  realRole: Role | null | undefined,
  realRoles?: Role[],
): boolean {
  if (realRole === "BUSINESS_ADMIN") return true;
  return hasBothStaffRoles(realRole, realRoles);
}

export function getUserRoles(user: {
  role: Role;
  roles?: unknown;
}): Role[] {
  const rawList = Array.isArray(user.roles) ? user.roles : [];
  const valid = rawList.filter((r): r is Role => isRole(r));
  const deduped = Array.from(new Set(valid));
  if (deduped.length > 0) return deduped;
  return [user.role];
}

export function getAllowedActiveRoles(
  realRole: Role,
  realRoles?: Role[],
): Role[] {
  if (realRole === "BUSINESS_ADMIN" || realRoles?.includes("BUSINESS_ADMIN")) {
    return ["BUSINESS_ADMIN", "STOREKEEPER", "SALES_REP"];
  }
  if (realRole === "SUPER_ADMIN") {
    return ["SUPER_ADMIN"];
  }
  const staffRoles = (realRoles ?? [realRole]).filter(
    (r): r is Role => r === "STOREKEEPER" || r === "SALES_REP",
  );
  const deduped = Array.from(new Set(staffRoles));
  return deduped.length > 0 ? deduped : [realRole];
}

export function hasBothStaffRoles(
  realRole: Role | null | undefined,
  realRoles?: Role[],
): boolean {
  if (!realRole || realRole === "BUSINESS_ADMIN" || realRole === "SUPER_ADMIN") {
    return false;
  }
  const roles = realRoles ?? [realRole];
  return roles.includes("STOREKEEPER") && roles.includes("SALES_REP");
}

export function formatRolesLabel(roles: Role[]): string {
  const labels = roles.map((r) => ROLE_LABEL[r]);
  if (labels.length === 0) return "";
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return labels.join(", ");
}

export function resolveActiveRole(
  realRole: Role,
  requestedActiveRole: unknown,
  realRoles?: Role[],
): Role {
  const allowed = getAllowedActiveRoles(realRole, realRoles);
  if (
    typeof requestedActiveRole === "string" &&
    isRole(requestedActiveRole) &&
    allowed.includes(requestedActiveRole)
  ) {
    return requestedActiveRole;
  }
  return allowed[0] ?? realRole;
}
