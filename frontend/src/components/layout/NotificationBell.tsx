"use client";

import { AlertTriangle, Bell, PackageX, Truck } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  useNotifications,
  type NotificationItem,
} from "@/lib/hooks/platform/use-notifications";
import { cn } from "@/lib/utils";

const ICONS: Record<NotificationItem["type"], { icon: typeof Bell; tone: string }> = {
  OUT_OF_STOCK: { icon: PackageX, tone: "text-danger" },
  OVERDUE_DELIVERY: { icon: Truck, tone: "text-warning" },
  LOW_STOCK: { icon: AlertTriangle, tone: "text-warning" },
};

/** Stock and delivery alerts for the owner and storekeepers. */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { data, isError } = useNotifications(true);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={total > 0 ? `Notifications, ${total} new` : "Notifications"}
        className="relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-11"
      >
        <Bell className="size-5" aria-hidden="true" />
        {total > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white"
          >
            {total > 99 ? "99+" : total}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-30 mt-1 rounded-xl border border-border bg-card shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:w-80">
          <p className="border-b border-border px-4 py-3 text-sm font-semibold text-foreground">
            Alerts
          </p>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              {isError ? "Alerts could not be loaded." : "Nothing needs attention."}
            </p>
          ) : (
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {items.map((item) => {
                const { icon: Icon, tone } = ICONS[item.type];
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className="flex min-h-11 items-start gap-3 px-4 py-3 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                    >
                      <Icon className={cn("mt-0.5 size-4 shrink-0", tone)} aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-foreground">
                          {item.title}
                        </span>
                        <span className="block text-xs text-muted-foreground">{item.detail}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {total > items.length && (
            <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
              Showing {items.length} of {total}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
