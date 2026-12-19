"use client";

// TEMPORARY dev tool: view the app as each role. Remove it when the real
// sign-in is connected.

import { useRouter } from "next/navigation";
import { ROLES, ROLE_HOME, ROLE_LABEL, isRole } from "@/lib/permissions";
import { setRoleCookie } from "@/lib/role-cookie";
import type { Role } from "@/types/platform";

export function RoleSwitcher({ role }: { role: Role }) {
  const router = useRouter();

  function onChange(value: string) {
    if (!isRole(value)) return;
    setRoleCookie(value);
    router.push(ROLE_HOME[value]);
    router.refresh();
  }

  return (
    <label className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
      <span className="hidden rounded bg-warning-soft px-1.5 py-0.5 font-medium text-warning sm:inline">
        Dev only
      </span>
      <span className="hidden sm:inline">View as</span>
      <select
        value={role}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 max-w-[132px] truncate rounded-lg border border-input bg-card px-2 text-xs text-foreground sm:max-w-none sm:text-sm"
        aria-label="View the app as another role"
      >
        {ROLES.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
    </label>
  );
}
