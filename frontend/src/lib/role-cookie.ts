// TEMPORARY: stores the chosen role, business status, and forced password-change
// flag in cookies (browser only). Replaced by the real server-issued HttpOnly
// session when the backend is connected.

import {
  BUSINESS_STATUS_COOKIE,
  FORCE_PASSWORD_CHANGE_COOKIE,
  ROLE_COOKIE,
} from "@/lib/permissions";
import type { BusinessStatus, Role } from "@/types/platform";

export function setBusinessStatusCookie(status: BusinessStatus) {
  document.cookie = `${BUSINESS_STATUS_COOKIE}=${status}; path=/; max-age=86400; samesite=lax`;
}

export function setForcePasswordChangeCookie(required: boolean) {
  if (required) {
    document.cookie = `${FORCE_PASSWORD_CHANGE_COOKIE}=1; path=/; max-age=3600; samesite=lax`;
  } else {
    document.cookie = `${FORCE_PASSWORD_CHANGE_COOKIE}=; path=/; max-age=0; samesite=lax`;
  }
}

export function setRoleCookie(
  role: Role,
  businessStatus: BusinessStatus = "ACTIVE",
  forcePasswordChange = false,
) {
  document.cookie = `${ROLE_COOKIE}=${role}; path=/; max-age=86400; samesite=lax`;
  setBusinessStatusCookie(businessStatus);
  setForcePasswordChangeCookie(forcePasswordChange);
}

export function clearAuthCookies() {
  document.cookie = `${ROLE_COOKIE}=; path=/; max-age=0; samesite=lax`;
  document.cookie = `${BUSINESS_STATUS_COOKIE}=; path=/; max-age=0; samesite=lax`;
  document.cookie = `${FORCE_PASSWORD_CHANGE_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
