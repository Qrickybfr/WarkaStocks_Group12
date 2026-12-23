"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bell,
  Building2,
  LogOut,
  Menu,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { logoutSession, switchActiveRole } from "@/components/auth/auth-api";
import { Select } from "@/components/ui/select";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/permissions";
import type { Role } from "@/types/platform";

export function Header({
  role,
  realRole,
  businessName,
  onMenuClick,
}: {
  role: Role;
  realRole?: Role;
  realRoles?: Role[];
  businessName?: string | null;
  onMenuClick: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const {
    branches,
    mode,
    currentBranchId,
    currentBranch,
    canChooseBranch,
    setCurrentBranch,
  } = useBranches({ enabled: role !== "SUPER_ADMIN" });

  const effectiveRealRole = realRole ?? role;
  const isRealOwner = effectiveRealRole === "BUSINESS_ADMIN";
  const isWorkingAsStaff = isRealOwner && role !== "BUSINESS_ADMIN";

  async function handleSignOut() {
    setSigningOut(true);
    setAccountMenuOpen(false);
    await logoutSession();
    queryClient.clear();
    router.push("/select-role");
    router.refresh();
  }

  async function handleSwitchRole(
    targetRole: Role,
    branchId?: string | null,
  ) {
    if (switchingRole) return;
    setSwitchingRole(true);
    try {
      await switchActiveRole(targetRole, branchId);
      queryClient.clear();
      router.push(ROLE_HOME[targetRole]);
      router.refresh();
    } finally {
      setSwitchingRole(false);
    }
  }

  const workingAsText =
    mode === "multi" && currentBranch
      ? `Working as ${ROLE_LABEL[role]} · ${currentBranch.name}`
      : `Working as ${ROLE_LABEL[role]}`;

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-2 border-b border-border bg-background/90 px-3 backdrop-blur sm:gap-3 sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open menu"
        className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent sm:size-11 lg:hidden"
      >
        <Menu className="size-5" />
      </button>

      {isWorkingAsStaff && (
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <span
            className="inline-flex max-w-[155px] items-center truncate rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary sm:max-w-none sm:px-3"
            title={workingAsText}
          >
            <span className="truncate">{workingAsText}</span>
          </span>
          <button
            type="button"
            disabled={switchingRole}
            onClick={() => void handleSwitchRole("BUSINESS_ADMIN", null)}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3"
          >
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Back to Business Owner</span>
            <span className="sm:hidden">Owner</span>
          </button>
        </div>
      )}

      {!isWorkingAsStaff && (
        <div className="relative hidden min-w-0 max-w-sm flex-1 sm:block">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder="Search..."
            aria-label="Search"
            className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </div>
      )}

      <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-3">
        {role === "BUSINESS_ADMIN" && (
          <Link
            href="/"
            aria-label="Go to home page"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent sm:px-3"
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Home</span>
          </Link>
        )}

        {role !== "SUPER_ADMIN" && mode === "multi" && (
          canChooseBranch && role !== "BUSINESS_ADMIN" ? (
            <div className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card pl-2.5 pr-1 text-xs font-medium text-foreground">
              <Building2
                className="size-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span className="hidden text-muted-foreground sm:inline">
                Working at:
              </span>
              <Select
                aria-label="Working at branch"
                value={currentBranchId ?? ""}
                onValueChange={(value) => setCurrentBranch(value || null)}
                className="h-7 w-auto min-w-24 border-0 bg-transparent px-1.5 text-xs font-semibold hover:border-0 focus-visible:ring-0"
              >
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </Select>
            </div>
          ) : !canChooseBranch && currentBranch ? (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-muted/60 px-2.5 text-xs font-medium text-foreground">
              <Building2
                className="size-3.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>{currentBranch.name}</span>
            </span>
          ) : null
        )}

        {role !== "SUPER_ADMIN" && businessName && (
          <span className="hidden items-center rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success md:inline-flex">
            {businessName}
          </span>
        )}

        {role === "SUPER_ADMIN" ? (
          <Link
            href="/admin/messages"
            aria-label="Business messages"
            className="relative flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent sm:size-11"
          >
            <Bell className="size-5" />
          </Link>
        ) : (
          <button
            type="button"
            aria-label="Notifications"
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent sm:size-11"
          >
            <Bell className="size-5" />
          </button>
        )}

        <div className="relative">
          <button
            type="button"
            onClick={() => setAccountMenuOpen((prev) => !prev)}
            aria-expanded={accountMenuOpen}
            aria-haspopup="menu"
            aria-label="Account menu"
            title={ROLE_LABEL[role]}
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 sm:size-9"
          >
            {ROLE_LABEL[role]
              .split(" ")
              .map((w) => w[0])
              .slice(0, 2)
              .join("")}
          </button>

          {accountMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-48 rounded-xl border border-border bg-card p-1.5 shadow-lg"
            >
              <div className="border-b border-border px-2.5 py-2">
                <p className="truncate text-xs font-semibold text-foreground">
                  {ROLE_LABEL[role]}
                </p>
                {role !== "SUPER_ADMIN" && businessName && (
                  <p className="truncate text-[11px] text-muted-foreground">
                    {businessName}
                  </p>
                )}
              </div>
              <button
                type="button"
                role="menuitem"
                disabled={signingOut}
                onClick={handleSignOut}
                className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-danger transition-colors hover:bg-danger-soft"
              >
                <LogOut className="size-3.5" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
