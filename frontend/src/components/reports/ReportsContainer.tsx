"use client";

import { useState } from "react";
import { getPresetRange } from "@/components/reports/ReportToolbar";
import {
  ReportsView,
  type ReportViewType,
} from "@/components/reports/ReportsView";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import {
  useSalesReport,
  useStockReport,
} from "@/lib/hooks/platform/use-reports";

function SalesReportContainer() {
  const { mode, currentBranchId, currentBranch } = useBranches();
  const [filters, setFilters] = useState<{ from: string; to: string }>(() =>
    getPresetRange("30d"),
  );
  const salesQuery = useSalesReport({
    from: filters.from,
    to: filters.to,
    locationId: mode === "multi" ? currentBranchId : undefined,
  });

  return (
    <ReportsView
      view="sales"
      salesData={salesQuery.data ?? null}
      isMultiBranch={mode === "multi"}
      branchName={currentBranch?.name ?? null}
      isLoading={salesQuery.isLoading}
      loadError={salesQuery.error ?? null}
      onRetry={() => void salesQuery.refetch()}
      onFiltersChange={(next) => {
        if (next.from && next.to) {
          setFilters({ from: next.from, to: next.to });
        }
      }}
    />
  );
}

function StockReportContainer() {
  const { branches, mode, currentBranchId, isLoading: branchesLoading } =
    useBranches();
  const [locationFilterOverride, setLocationFilterOverride] = useState<
    string | null
  >(null);
  const defaultLoc = mode === "multi" ? (currentBranchId ?? "") : "";
  const activeLocFilter =
    mode === "multi" ? (locationFilterOverride ?? defaultLoc) : "";

  const stockQuery = useStockReport({
    locationId: activeLocFilter || undefined,
  });

  return (
    <ReportsView
      view="stock"
      stockData={stockQuery.data ?? null}
      locations={branches}
      isMultiBranch={mode === "multi"}
      defaultLocationId={defaultLoc}
      isLoading={stockQuery.isLoading || branchesLoading}
      loadError={stockQuery.error ?? null}
      onRetry={() => {
        void stockQuery.refetch();
      }}
      onFiltersChange={(next) => {
        if (next.locationId !== undefined) {
          setLocationFilterOverride(next.locationId);
        }
      }}
    />
  );
}

export function ReportsContainer({ view }: { view: ReportViewType }) {
  if (view === "stock") {
    return <StockReportContainer />;
  }
  return <SalesReportContainer />;
}

