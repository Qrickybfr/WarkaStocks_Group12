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
    <div className="w-full max-w-[540px]">
      <div className="flex items-center justify-center gap-2.5">
        <WarkaBoxMark />
        <span className="font-serif text-2xl font-bold tracking-tight text-foreground">
          Warka Stocks
        </span>
      </div>

      <div className="mt-7 overflow-hidden rounded-3xl border border-border bg-card shadow-[0_12px_36px_rgba(16,35,26,0.06)]">
        <div
          className={cn(
            "h-1.5 w-full",
            isSuspended ? "bg-danger" : "bg-primary",
          )}
        />

        <div className="p-6 sm:p-9">
          <div className="flex items-center gap-3">
            <span
              className={cn(
                "flex size-11 shrink-0 items-center justify-center rounded-2xl",
                isSuspended
                  ? "bg-danger-soft text-danger"
                  : "bg-secondary text-primary",
              )}
            >
              {isSuspended ? (
                <Ban className="size-5" aria-hidden="true" />
              ) : (
                <Clock className="size-5" aria-hidden="true" />
              )}
            </span>
            <span
              className={cn(
                "text-xs font-semibold tracking-wide",
                isSuspended ? "text-danger" : "text-primary",
              )}
            >
              {isSuspended ? "Account Suspended" : "Pending Admin Approval"}
            </span>
          </div>

          <h1 className="mt-5 font-serif text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {isSuspended
              ? "Your Business Account is Suspended"
              : "Your Application is Under Review"}
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {isSuspended
              ? "Your business account has been suspended and cannot access the workspace. Please contact the platform administrator for assistance."
              : "Our platform team is checking your business details. Once your application is approved, you can sign in to access your dashboard."}
          </p>

          <div className="mt-7 flex flex-col gap-3 border-t border-border pt-6 sm:flex-row sm:items-center">
            <Button
              type="button"
              disabled={leaving}
              onClick={handleBackToRoleSelection}
              className="min-h-11 flex-1 rounded-full px-5"
            >
              <ArrowLeft className="size-4" />
              <span>
                {leaving
                  ? "Signing out..."
                  : isSuspended
                    ? "Sign out"
                    : "Back to Role Selection"}
              </span>
            </Button>
            <Link
              href="/"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-input bg-card px-5 text-sm font-medium text-foreground transition-colors hover:bg-muted/60"
            >
              <Home className="size-4" />
              <span>Return to Website</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
