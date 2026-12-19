"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { label: "Profile", href: "/settings/business" },
  { label: "Staff & Access", href: "/settings/users" },
  { label: "Inventory", href: "/settings/inventory" },
  { label: "Notifications", href: "/settings/notifications" },
  { label: "Security", href: "/settings/security" },
] as const;

export function SettingsTabs() {
  const pathname = usePathname();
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
            className={cn(
              "-mb-px shrink-0 border-b-2 px-1 py-3 text-sm font-medium transition-colors",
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
