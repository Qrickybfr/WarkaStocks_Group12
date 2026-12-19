"use client";

import { Bell, Menu, Search } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import {
  getServerResetRequestsSnapshot,
  loadResetRequests,
  subscribeMockAuthStore,
} from "@/lib/mock-auth-store";
import { ROLE_LABEL } from "@/lib/permissions";
import type { Role } from "@/types/platform";
import { RoleSwitcher } from "./RoleSwitcher";

export function Header({
  role,
  onMenuClick,
}: {
  role: Role;
  onMenuClick: () => void;
}) {
  const resetRequests = useSyncExternalStore(
    subscribeMockAuthStore,
    loadResetRequests,
    getServerResetRequestsSnapshot,
  );
  const pendingResets =
    role === "SUPER_ADMIN"
      ? resetRequests.filter((r) => r.status === "PENDING").length
      : 0;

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

      <div className="relative hidden min-w-0 max-w-sm flex-1 sm:block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          placeholder="Search..."
          aria-label="Search"
          className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      </div>

      <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-3">
        {role !== "SUPER_ADMIN" && (
          <span className="hidden items-center rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success md:inline-flex">
            Workspace: Mida Mobile
          </span>
        )}
        <RoleSwitcher role={role} />

        {role === "SUPER_ADMIN" ? (
          <Link
            href="/admin/businesses?tab=password-resets"
            aria-label={
              pendingResets > 0
                ? `${pendingResets} pending password reset requests`
                : "Notifications"
            }
            title={
              pendingResets > 0
                ? `${pendingResets} pending owner password reset request(s)`
                : "No pending password reset requests"
            }
            className="relative flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent sm:size-11"
          >
            <Bell className="size-5" />
            {pendingResets > 0 && (
              <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] font-bold text-white">
                {pendingResets > 9 ? "9+" : pendingResets}
              </span>
            )}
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

        <div
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground sm:size-9"
          title={ROLE_LABEL[role]}
        >
          {ROLE_LABEL[role]
            .split(" ")
            .map((w) => w[0])
            .slice(0, 2)
            .join("")}
        </div>
      </div>
    </header>
  );
}
