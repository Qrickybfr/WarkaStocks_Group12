"use client";

import { Bell, Menu, Search } from "lucide-react";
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
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open menu"
        className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent lg:hidden"
      >
        <Menu className="size-5" />
      </button>

      <div className="relative hidden max-w-sm flex-1 sm:block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          placeholder="Search..."
          aria-label="Search"
          className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      </div>

      <div className="ml-auto flex items-center gap-3">
        {role !== "SUPER_ADMIN" && (
          <span className="hidden items-center rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success md:inline-flex">
            Workspace: Mida Mobile
          </span>
        )}
        <RoleSwitcher role={role} />
        <button
          type="button"
          aria-label="Notifications"
          className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent"
        >
          <Bell className="size-5" />
        </button>
        <div
          className="flex size-9 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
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
