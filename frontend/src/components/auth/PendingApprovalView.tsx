"use client";

import { ArrowLeft, Ban, Clock, Home, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { WarkaBoxMark } from "@/components/auth/AuthIcons";
import { Button } from "@/components/ui/button";
import { clearAuthCookies } from "@/lib/role-cookie";
import { cn } from "@/lib/utils";

export function PendingApprovalView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSuspended = searchParams.get("status") === "suspended";

  function handleBackToLogin() {
    clearAuthCookies();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="w-full max-w-[520px]">
      <div className="flex flex-col items-center text-center">
        <WarkaBoxMark />
        <h1 className="mt-3 font-serif text-[26px] font-bold tracking-tight text-[#0d3b29]">
          Warka Inventory
        </h1>
      </div>

      <div className="mt-6 rounded-2xl border border-[#eaecf0] bg-card p-6 text-center shadow-[0_8px_30px_rgba(16,35,26,0.06)] sm:p-8">
        <div
          className={cn(
            "mx-auto flex size-14 items-center justify-center rounded-full",
            isSuspended
              ? "bg-danger-soft text-danger"
              : "bg-warning-soft text-warning",
          )}
        >
          {isSuspended ? (
            <Ban className="size-7" />
          ) : (
            <Clock className="size-7" />
          )}
        </div>

        <span
          className={cn(
            "mt-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider",
            isSuspended
              ? "bg-danger-soft text-danger"
              : "bg-warning-soft text-warning",
          )}
        >
          {isSuspended ? "Account Suspended" : "Pending Admin Approval"}
        </span>

        <h2 className="mt-3 font-serif text-2xl font-bold text-[#0d3b29]">
          {isSuspended
            ? "Your business access is suspended"
            : "Your business is waiting for approval"}
        </h2>

        <p className="mt-2 text-sm leading-relaxed text-[#667085]">
          {isSuspended
            ? "Your workspace is currently suspended and the Executive Dashboard cannot be accessed. Please contact the platform administrator to reactivate your account."
            : "Your business registration is under review by a Super Admin. The Executive Dashboard and inventory tools remain locked until your business status is approved."}
        </p>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-primary/15 bg-secondary/50 p-3.5 text-left text-xs text-secondary-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            Protected route guard active: unapproved or suspended businesses are
            automatically blocked from <code>/dashboard</code> and workspace
            routes.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button type="button" onClick={handleBackToLogin} className="px-5">
            <ArrowLeft className="size-4" />
            <span>Back to Sign in</span>
          </Button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-input bg-card px-4 text-sm font-medium text-foreground hover:bg-muted/60"
          >
            <Home className="size-4" />
            <span>Return to Website</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
