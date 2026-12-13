// TEMPORARY: stores the chosen role in a cookie (browser only).
// Replaced by the real session when the backend is connected.

import { ROLE_COOKIE } from "@/lib/permissions";
import type { Role } from "@/types/platform";

export function setRoleCookie(role: Role) {
  document.cookie = `${ROLE_COOKIE}=${role}; path=/; max-age=86400; samesite=lax`;
}
