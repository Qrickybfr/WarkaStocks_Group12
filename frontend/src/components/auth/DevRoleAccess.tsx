"use client";

import { ChevronDown, ShieldAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DemoLogin } from "@/components/auth/DemoLogin";
import { setRoleCookie } from "@/lib/role-cookie";
import { cn } from "@/lib/utils";

export function DevRoleAccess() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  function testPendingApprovalGate() {
    setRoleCookie("BUSINESS_ADMIN", "PENDING");
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="mt-4 w-full rounded-xl border border-border/80 bg-card/90 shadow-xs">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <span className="flex items-center gap-2">
          <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[11px] font-semibold text-warning">
            Dev only
          </span>
          <span>Quick role sign-in for testing</span>
        </span>
        <ChevronDown
          className={cn(
            "size-4 transition-transform",
            open && "rotate-180",
          )}
        />
      </button>

      {open && (
        <div className="border-t border-border/70 px-4 pb-4 pt-3">
          <p className="mb-3 text-xs text-muted-foreground">
            Temporary sign-in: choose an approved role to set the session cookie
            and explore the app.
          </p>
          <DemoLogin />

          <button
            type="button"
            onClick={testPendingApprovalGate}
            className="mt-3 flex min-h-10 w-full cursor-pointer items-center justify-between rounded-lg border border-warning/30 bg-warning-soft/60 px-3.5 text-xs font-medium text-warning hover:bg-warning-soft"
          >
            <span className="flex items-center gap-2">
              <ShieldAlert className="size-3.5" />
              <span>Test Pending Business (blocks /dashboard)</span>
            </span>
            <span>/pending-approval</span>
          </button>
        </div>
      )}
    </div>
  );
}
