"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import {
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

