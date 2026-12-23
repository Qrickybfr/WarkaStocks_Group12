"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSettingsDirty } from "@/components/settings/SettingsDirtyContext";
import { cn } from "@/lib/utils";

const TABS = [
  { label: "Business", href: "/settings/business" },
  { label: "Staff & Access", href: "/settings/users" },
  { label: "Stock & Alerts", href: "/settings/inventory" },
  { label: "Account", href: "/settings/security" },
] as const;

export function SettingsTabs() {
  const pathname = usePathname();
  const { confirmLeaveIfDirty } = useSettingsDirty();

  return (
    <div
      className="mb-6 flex gap-6 overflow-x-auto border-b border-border"
      role="tablist"
    >
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={active}
            onClick={(e) => {
              if (!active && !confirmLeaveIfDirty()) {
                e.preventDefault();
              }
            }}
            className={cn(
              "-mb-px flex min-h-11 shrink-0 items-center border-b-2 px-1 text-sm font-medium transition-colors",
              active
                ? "border-primary font-semibold text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
