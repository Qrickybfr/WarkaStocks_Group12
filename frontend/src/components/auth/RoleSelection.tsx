"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ShoppingCart, Warehouse } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { WarkaLogoMark } from "@/components/auth/AuthIcons";
import { switchActiveRole } from "@/components/auth/auth-api";
import { getErrorMessage } from "@/lib/errors";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/permissions";
import type { Role } from "@/types/platform";

const ROLE_DETAILS = {
  STOREKEEPER: {
    icon: Warehouse,
    description:
      "Track stock levels, receive deliveries, adjust counts and move items between branches.",
  },
  SALES_REP: {
    icon: ShoppingCart,
    description:
      "Record customer orders, check available stock and keep customer details up to date.",
  },
} as const;

/** Shown after sign-in to staff whose one account holds more than one role. */
export function RoleSelection({
  roles,
  userName,
}: {
  roles: Role[];
  userName: string | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pendingRole, setPendingRole] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(role: Role) {
    setPendingRole(role);
    setError(null);
    try {
      await switchActiveRole(role);
      queryClient.clear();
      router.push(ROLE_HOME[role]);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : getErrorMessage(err));
      setPendingRole(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex flex-col items-center text-center">
        <WarkaLogoMark />
        <h1 className="mt-4 font-serif text-3xl font-bold tracking-tight text-foreground">
          {userName ? `Welcome, ${userName}` : "Welcome"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          What are you working on? You can change this later from the menu.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="mt-6 rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          {error}
        </p>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {roles.map((role) => {
          if (role !== "STOREKEEPER" && role !== "SALES_REP") return null;
          const { icon: Icon, description } = ROLE_DETAILS[role];
          return (
            <button
              key={role}
              type="button"
              disabled={pendingRole !== null}
              onClick={() => void choose(role)}
              className="group flex cursor-pointer flex-col items-start rounded-2xl border border-border bg-card p-6 text-left transition-colors hover:border-primary/40 hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait disabled:opacity-60"
            >
              <span className="flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="mt-4 font-serif text-lg font-bold text-foreground">
                {ROLE_LABEL[role]}
              </span>
              <span className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {description}
              </span>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary">
                {pendingRole === role ? "Opening…" : "Continue"}
                <ArrowRight className="size-4" aria-hidden="true" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
