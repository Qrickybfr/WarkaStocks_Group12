"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import logo from "@/assets/Warks_stocks_logo.png";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { ROLE_LABEL, getNav } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/platform";
import { LogoutButton } from "./LogoutButton";
import { navIcons } from "./nav-icons";

export function Sidebar({
  role,
  userName,
  onNavigate,
}: {
  role: Role;
  userName?: string | null;
  onNavigate?: () => void;
}) {
  const displayName = userName?.trim() || ROLE_LABEL[role];
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { mode } = useBranches();
  const items = getNav(role).filter(
    (item) =>
      !(
        role !== "SUPER_ADMIN" &&
        mode === "single" &&
        item.href === "/stock/transfer"
      ),
  );
  const main = items.filter((i) => !i.bottom);
  const bottom = items.filter((i) => i.bottom);

  // the item with the longest matching path (and matching query if present) is the active one
  const active = items
    .filter((i) => {
      const [rawBase, rawQuery] = (i.match ?? i.href).split("?");
      const pathMatches =
        pathname === rawBase || pathname.startsWith(rawBase + "/");
      if (!pathMatches) return false;
      if (!rawQuery) return true;
      const expected = new URLSearchParams(rawQuery);
      for (const [key, val] of expected.entries()) {
        if (searchParams.get(key) !== val) return false;
      }
      return true;
    })
    .sort((a, b) => (b.match ?? b.href).length - (a.match ?? a.href).length)[0];

  function renderItem(item: (typeof items)[number]) {
    const Icon = navIcons[item.icon];
    const isActive = active?.href === item.href;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
          isActive
            ? "bg-primary text-primary-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
        )}
      >
        <Icon className="size-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto px-3 py-4">
      <div className="mb-6 flex items-center gap-3 px-2">
        <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg">
          <Image
            src={logo}
            alt="Warka Stocks logo"
            width={44}
            height={44}
            className="h-full w-full scale-[1.85] object-contain"
            priority
          />
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold">Warka Stocks</p>
          <p className="text-xs text-muted-foreground">
            {role === "SUPER_ADMIN" ? "Enterprise Admin" : "Inventory Platform"}
          </p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1" aria-label="Main">
        {main.map(renderItem)}
      </nav>

      <div className="flex flex-col gap-1 border-t border-border pt-3">
        {bottom.map(renderItem)}
        <LogoutButton role={role} onAfterClick={onNavigate} />
        <div className="mt-2 flex items-center gap-3 rounded-lg bg-muted px-3 py-2">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
            {initials}
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-medium">{displayName}</p>
            <p className="truncate text-xs text-muted-foreground">
              {userName?.trim() ? ROLE_LABEL[role] : "Signed in"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
