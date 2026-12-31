"use client";

import { useState } from "react";
import { PurchaseReport } from "@/components/reports/PurchaseReport";
import { getPresetRange } from "@/components/reports/ReportToolbar";
import { SalesReport } from "@/components/reports/SalesReport";
import { StockReport } from "@/components/reports/StockReport";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import {
  usePurchaseReport,
  useSalesReport,
  useStockReport,
} from "@/lib/hooks/platform/use-reports";

export type ReportViewType = "sales" | "purchases" | "stock";

/** The branch and dates a report is limited to. It opens on the branch in use. */
function useReportFilters() {
  const { branches, mode, currentBranchId, isLoading } = useBranches();
  const isMultiBranch = mode === "multi";
  const [range, setRange] = useState(() => getPresetRange("30d"));
  const [branchOverride, setBranchOverride] = useState<string | null>(null);
  const defaultLocationId = isMultiBranch ? (currentBranchId ?? "") : "";
  const locationId = isMultiBranch ? (branchOverride ?? defaultLocationId) : "";

  return {
    range,
    locationId: locationId || undefined,
    branchesLoading: isLoading,
    shared: {
      locations: branches,
      isMultiBranch,
      defaultLocationId,
      onFiltersChange: (next: {
        from?: string;
        to?: string;
        locationId?: string;
      }) => {
        if (next.from && next.to) setRange({ from: next.from, to: next.to });
        if (next.locationId !== undefined) setBranchOverride(next.locationId);
      },
    },
  };
}

function SalesReportContainer() {
  const { range, locationId, branchesLoading, shared } = useReportFilters();
  const query = useSalesReport({ ...range, locationId, enabled: !branchesLoading });
  return (
    <SalesReport
      {...shared}
      data={query.data ?? null}
      isLoading={query.isLoading || branchesLoading}
      loadError={query.error}
      onRetry={() => void query.refetch()}
    />
  );
}

function PurchaseReportContainer() {
  const { range, locationId, branchesLoading, shared } = useReportFilters();
  const query = usePurchaseReport({ ...range, locationId, enabled: !branchesLoading });
  return (
    <PurchaseReport
      {...shared}
      data={query.data ?? null}
      isLoading={query.isLoading || branchesLoading}
      loadError={query.error}
      onRetry={() => void query.refetch()}
    />
  );
}

function StockReportContainer() {
  const { locationId, branchesLoading, shared } = useReportFilters();
  const query = useStockReport({ locationId, enabled: !branchesLoading });
  return (
    <StockReport
      {...shared}
      data={query.data ?? null}
      isLoading={query.isLoading || branchesLoading}
      loadError={query.error}
      onRetry={() => void query.refetch()}
    />
  );
}

export function ReportsContainer({ view }: { view: ReportViewType }) {
  if (view === "stock") return <StockReportContainer />;
  if (view === "purchases") return <PurchaseReportContainer />;
  return <SalesReportContainer />;
}
