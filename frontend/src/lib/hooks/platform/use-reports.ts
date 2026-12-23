"use client";

import { useQuery } from "@tanstack/react-query";
import type { BusinessReportDays } from "@/components/reports/buildBusinessReport";
import { queryKeys } from "@/lib/query-keys";
import {
  getTempBusinessReport,
  getTempSalesReport,
  getTempStockReport,
} from "@/lib/temp-store/store-api";

export function useSalesReport(filters: {
  from?: string;
  to?: string;
  locationId?: string | null;
}) {
  return useQuery({
    queryKey: queryKeys.report("sales", filters),
    queryFn: () => getTempSalesReport(filters),
  });
}

export function useStockReport(filters?: { locationId?: string | null }) {
  return useQuery({
    queryKey: queryKeys.report("stock", filters ?? {}),
    queryFn: () => getTempStockReport(filters),
  });
}

export function useBusinessReport(filters: {
  days: BusinessReportDays;
  locationId?: string | null;
}) {
  return useQuery({
    queryKey: queryKeys.report("business", filters),
    queryFn: () => getTempBusinessReport(filters),
  });
}
