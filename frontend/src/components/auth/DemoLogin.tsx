"use client";

// TEMPORARY sign-in: pick a role to enter the app. Ezbel replaces this with
// the real email and password form when the backend is connected.

import { useRouter } from "next/navigation";
import { ROLES, ROLE_HOME, ROLE_LABEL } from "@/lib/permissions";
import { setRoleCookie } from "@/lib/role-cookie";
import type { Role } from "@/types/platform";

export function DemoLogin() {
  const router = useRouter();

  function signInAs(role: Role) {
    setRoleCookie(role);
    router.push(ROLE_HOME[role]);
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      {ROLES.map((role) => (
        <button
          key={role}
          type="button"
          onClick={() => signInAs(role)}
          className="flex min-h-11 items-center justify-between rounded-lg border border-input bg-card px-4 text-sm font-medium hover:bg-accent"
        >
          {ROLE_LABEL[role]}
          <span className="text-xs text-muted-foreground">{ROLE_HOME[role]}</span>
        </button>
      ))}
    </div>
  );
}
