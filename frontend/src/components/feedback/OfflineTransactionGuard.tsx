"use client";

import { AlertTriangle, WifiOff } from "lucide-react";
import { usePathname } from "next/navigation";
import { useNetworkStatus } from "@/components/feedback/OnlineStatusProvider";
import { cn } from "@/lib/utils";

type RestrictionKind = "selling" | "receiving" | "list-notice" | null;

export function getOfflineRestrictionInfo(pathname: string): {
  kind: RestrictionKind;
  title: string;
  description: string;
} {
  if (pathname === "/orders/new" || pathname.startsWith("/orders/")) {
    return {
      kind: "selling",
      title: "Selling is disabled while offline",
      description:
        "An active internet connection is required to create sales orders or mark orders complete. Reconnect to restore selling.",
    };
  }

  if (pathname === "/purchases/new" || pathname.startsWith("/purchases/")) {
    return {
      kind: "receiving",
      title: "Stock receiving is disabled while offline",
      description:
        "An active internet connection is required to create purchase orders or receive incoming stock. Reconnect to continue.",
    };
  }

  if (pathname === "/orders" || pathname === "/purchases") {
    return {
      kind: "list-notice",
      title:
        pathname === "/orders"
          ? "Selling transactions are disabled offline"
          : "Stock-receiving transactions are disabled offline",
      description:
        "You can browse cached order information, but submitting new sales or stock receipts requires an internet connection.",
    };
  }

  if (/^\/(stock\/(transfer|adjust)|ai|settings)(\/|$)/.test(pathname)) {
    return {
      kind: "receiving",
      title: "This page needs a connection",
      description: "Changes cannot be saved while offline. Reconnect to continue.",
    };
  }

  return { kind: null, title: "", description: "" };
}

export function OfflineTransactionGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { isOnline } = useNetworkStatus();

  if (isOnline) {
    return <>{children}</>;
  }

  const info = getOfflineRestrictionInfo(pathname);
  if (!info.kind) {
    return <>{children}</>;
  }

  const isHardLocked = info.kind === "selling" || info.kind === "receiving";

  return (
    <div className="min-w-0 space-y-4">
      <div
        role="alert"
        className={cn(
          "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-xs leading-relaxed sm:px-4 sm:py-3.5 sm:text-sm",
          isHardLocked
            ? "border-danger/30 bg-danger-soft text-danger"
            : "border-warning/30 bg-warning-soft text-warning",
        )}
      >
        <span className="mt-0.5 shrink-0">
          {isHardLocked ? (
            <WifiOff className="size-4" />
          ) : (
            <AlertTriangle className="size-4" />
          )}
        </span>
        <div className="min-w-0">
          <p className="font-semibold">{info.title}</p>
          <p className="mt-0.5 text-xs opacity-90">{info.description}</p>
        </div>
      </div>

      {isHardLocked ? (
        <div
          onSubmitCapture={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClickCapture={(e) => {
            const target = e.target as HTMLElement | null;
            if (target?.closest("button, [type='submit'], a[href*='/new']")) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          <fieldset
            disabled
            aria-disabled="true"
            className="min-w-0 pointer-events-none opacity-60 select-none"
          >
            {children}
          </fieldset>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

export function OfflineActionGuard({
  actionLabel,
  children,
}: {
  actionLabel: string;
  children: React.ReactNode;
}) {
  const { isOnline } = useNetworkStatus();

  if (isOnline) {
    return <>{children}</>;
  }

  return (
    <div className="space-y-2">
      <div
        role="alert"
        className="flex items-center gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
      >
        <WifiOff className="size-3.5 shrink-0" />
        <span>
          Internet connection required: {actionLabel} is unavailable while
          offline.
        </span>
      </div>
      <fieldset
        disabled
        aria-disabled="true"
        className="min-w-0 pointer-events-none opacity-55"
      >
        {children}
      </fieldset>
    </div>
  );
}
