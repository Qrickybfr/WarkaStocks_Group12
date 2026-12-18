"use client";

// TEMPORARY sign-in: pick a role to enter the app. Replaced with real
// email and password authentication when the backend is connected.

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ROLES, ROLE_HOME, ROLE_LABEL, isRole } from "@/lib/permissions";
import { setRoleCookie } from "@/lib/role-cookie";
import type { Role } from "@/types/platform";

export function DemoLogin() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawSelectedRole = searchParams.get("role");
  const selectedRole = isRole(rawSelectedRole) ? rawSelectedRole : null;
  const [mismatchError, setMismatchError] = useState<string | null>(null);

  function signInAs(role: Role) {
    if (selectedRole && role !== selectedRole) {
      setMismatchError(
        `Role mismatch: you selected ${ROLE_LABEL[selectedRole]}, so signing in with a ${ROLE_LABEL[role]} account is blocked. Change your selected role or pick the matching account.`,
      );
      return;
    }
    setMismatchError(null);
    setRoleCookie(role);
    router.push(ROLE_HOME[role]);
    router.refresh();
  }

  return (
    <div className="space-y-2.5">
      {mismatchError && (
        <div
          role="alert"
          className="rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger"
        >
          {mismatchError}
        </div>
      )}
      <div className="grid gap-2">
        {ROLES.map((role) => (
          <button
            key={role}
            type="button"
            onClick={() => signInAs(role)}
            className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg border border-input bg-card px-4 text-sm font-medium hover:bg-accent"
          >
            <span>{ROLE_LABEL[role]}</span>
            <span className="text-xs text-muted-foreground">
              {ROLE_HOME[role]}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
