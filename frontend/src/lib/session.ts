// TEMPORARY session: the role, business status, and forced password-change
// flag are kept in cookies so every page can be viewed as each role.
// Replace with the real server-verified session when the backend is ready.

import { cookies } from "next/headers";
import {
  BUSINESS_STATUS_COOKIE,
  FORCE_PASSWORD_CHANGE_COOKIE,
  ROLE_COOKIE,
  isBusinessStatus,
  isRole,
} from "@/lib/permissions";
import type { BusinessStatus, Role } from "@/types/platform";

export async function getRole(): Promise<Role | null> {
  const store = await cookies();
  const value = store.get(ROLE_COOKIE)?.value;
  return isRole(value) ? value : null;
}

export async function getBusinessStatus(): Promise<BusinessStatus | null> {
  const store = await cookies();
  const value = store.get(BUSINESS_STATUS_COOKIE)?.value;
  return isBusinessStatus(value) ? value : null;
}

export async function getMustChangePassword(): Promise<boolean> {
  const store = await cookies();
  return store.get(FORCE_PASSWORD_CHANGE_COOKIE)?.value === "1";
}
