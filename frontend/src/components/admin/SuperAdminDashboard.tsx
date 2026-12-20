"use client";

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
    </div>
  );
}
