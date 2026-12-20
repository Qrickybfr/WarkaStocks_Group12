"use client";

import { Lock } from "lucide-react";
import { AdminStatCards } from "@/components/admin/AdminStatCards";
import { RegistrationsTrendChart } from "@/components/admin/RegistrationsTrendChart";
import { BASE_TOTALS } from "@/components/admin/admin-dashboard-data";
import { useAdminDashboard } from "@/lib/hooks/platform/use-admin";

export function SuperAdminDashboard() {
  const dashboardQuery = useAdminDashboard();
  const counts = dashboardQuery.data?.counts ?? BASE_TOTALS;
  const applications = dashboardQuery.data?.applications ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Welcome back, Super Admin
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Platform &amp; business verification overview
        </p>
      </div>

      <AdminStatCards counts={counts} />

      <RegistrationsTrendChart applications={applications} />

      <div className="flex items-start gap-2.5 rounded-xl border border-primary/15 bg-secondary/45 px-4 py-3 text-xs text-secondary-foreground">
        <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Lock className="size-3.5" />
        </div>
        <p>
          <strong>Privacy by Design:</strong> The Super Admin oversees business
          registration status and verification compliance only and never accesses
          any business&apos;s sales, stock, or customer data.
        </p>
      </div>
    </div>
  );
}
