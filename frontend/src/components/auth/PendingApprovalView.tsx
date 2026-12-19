"use client";

import { ArrowLeft, Ban, Clock, Home } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { WarkaBoxMark } from "@/components/auth/AuthIcons";
import { logoutSession } from "@/components/auth/auth-api";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function PendingApprovalView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isSuspended = searchParams.get("status") === "suspended";
  const [leaving, setLeaving] = useState(false);

  async function handleBackToRoleSelection() {
    setLeaving(true);
    await logoutSession();
    router.push("/select-role");
    router.refresh();
  }

  return (
    <div className="w-full max-w-[520px]">
      <div className="flex flex-col items-center text-center">
        <WarkaBoxMark />
        <h1 className="mt-3 font-serif text-[26px] font-bold tracking-tight text-[#0d3b29]">
          Warka Stocks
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
            ? "Your Business Account is Suspended"
            : "Your Application is Under Review"}
        </h2>

        <p className="mt-2 text-sm leading-relaxed text-[#667085]">
          {isSuspended
            ? "Your business account has been suspended and cannot access the workspace. Please contact the platform administrator for assistance."
            : "Our platform team is checking your business details. Once your application is approved, you can sign in to access your dashboard."}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            disabled={leaving}
            onClick={handleBackToRoleSelection}
            className="px-5"
          >
            <ArrowLeft className="size-4" />
            <span>Back to Role Selection</span>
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
