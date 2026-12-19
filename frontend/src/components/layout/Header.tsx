"use client";

import { Bell, LogOut, Menu, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { logoutSession } from "@/components/auth/auth-api";
import { ROLE_LABEL } from "@/lib/permissions";
import type { Role } from "@/types/platform";

export function Header({
  role,
  businessName,
  onMenuClick,
}: {
  role: Role;
  businessName?: string | null;
  onMenuClick: () => void;
}) {
  const router = useRouter();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    setAccountMenuOpen(false);
    await logoutSession();
    router.push("/select-role");
    router.refresh();
  }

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
        {role !== "SUPER_ADMIN" && businessName && (
          <span className="hidden items-center rounded-full bg-success-soft px-3 py-1 text-xs font-medium text-success md:inline-flex">
            {businessName}
          </span>
        )}

        {role === "SUPER_ADMIN" ? (
          <Link
            href="/admin/businesses?tab=password-resets"
            aria-label="Notifications"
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
