"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { AdminStatCards } from "@/components/admin/AdminStatCards";
import { RegistrationsTrendChart } from "@/components/admin/RegistrationsTrendChart";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/errors";
import { useAdminDashboard } from "@/lib/hooks/platform/use-admin";

export function SuperAdminDashboard() {
  const dashboardQuery = useAdminDashboard();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Platform Overview
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Monitor business registrations, approvals, and platform activity.
        </p>
      </div>

      {dashboardQuery.isLoading ? (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-2xl border border-[#eaecf0] bg-muted/40"
              />
            ))}
          </div>
          <div className="h-[310px] animate-pulse rounded-2xl border border-[#eaecf0] bg-muted/40" />
        </div>
      ) : dashboardQuery.isError || !dashboardQuery.data ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-danger/30 bg-danger-soft/40 p-8 text-center"
        >
          <AlertTriangle className="size-8 text-danger" />
          <p className="mt-3 text-sm font-semibold text-foreground">
            Failed to load platform dashboard
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {getErrorMessage(dashboardQuery.error)}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => dashboardQuery.refetch()}
            className="mt-4"
          >
            <RotateCcw className="size-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      ) : (
        <>
          <AdminStatCards counts={dashboardQuery.data.counts} />
          <RegistrationsTrendChart
            registrationsByDay={dashboardQuery.data.registrationsByDay}
          />
        </>
      )}
    </div>
  );
}
