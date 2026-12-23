"use client";

import {
  SalesReport,
  type SalesReportData,
} from "@/components/reports/SalesReport";
import {
  StockReport,
  type StockReportData,
} from "@/components/reports/StockReport";
import type { Location } from "@/types/platform";

export type ReportViewType = "sales" | "stock";

export interface ReportsViewProps {
  view: ReportViewType;
  salesData?: SalesReportData | null;
  stockData?: StockReportData | null;
  locations?: Location[];
  isMultiBranch?: boolean;
  branchName?: string | null;
  defaultLocationId?: string;
  isLoading?: boolean;
  loadError?: unknown;
  onRetry?: () => void;
  onFiltersChange?: (filters: {
    from?: string;
    to?: string;
    locationId?: string;
  }) => void;
}

export function ReportsView({
  view,
  salesData = null,
  stockData = null,
  locations = [],
  isMultiBranch = false,
  branchName = null,
  defaultLocationId = "",
  isLoading = false,
  loadError = null,
  onRetry,
  onFiltersChange,
}: ReportsViewProps) {
  if (view === "stock") {
    return (
      <StockReport
        data={stockData}
        locations={locations}
        isMultiBranch={isMultiBranch}
        defaultLocationId={defaultLocationId}
        isLoading={isLoading}
        loadError={loadError}
        onRetry={onRetry}
        onFiltersChange={(filters) => onFiltersChange?.(filters)}
      />
    );
  }

  return (
    <SalesReport
      data={salesData}
      isMultiBranch={isMultiBranch}
      branchName={branchName}
      isLoading={isLoading}
      loadError={loadError}
      onRetry={onRetry}
      onFiltersChange={(filters) => onFiltersChange?.(filters)}
    />
  );
}

