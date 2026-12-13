// TEMPORARY session: the role is kept in a cookie so every page can be
// viewed as each role. Replace with the real session when the backend is ready.

import { cookies } from "next/headers";
import { ROLE_COOKIE, isRole } from "@/lib/permissions";
import type { Role } from "@/types/platform";

export async function getRole(): Promise<Role | null> {
  const store = await cookies();
  const value = store.get(ROLE_COOKIE)?.value;
  return isRole(value) ? value : null;
}
