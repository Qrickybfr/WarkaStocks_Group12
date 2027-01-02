"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import type { BackendStockMovementDTO } from "@/lib/api/mappers/inventory";
import type { PaginatedResponse } from "@/lib/api/pagination";
import { queryKeys } from "@/lib/query-keys";

export const MOVEMENTS_PAGE_SIZE = 25;

export interface StockMovementFilters {
  search: string;
  locationId: string;
  type: string;
  /** Business days (YYYY-MM-DD) in Addis Ababa. */
  from: string;
  to: string;
  page: number;
}

/** One page of stock movements, newest first, filtered by the server. */
export function useStockMovements(filters: StockMovementFilters) {
  return useQuery<PaginatedResponse<BackendStockMovementDTO>>({
    queryKey: queryKeys.stockMovements({ ...filters }),
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(filters.page),
        pageSize: String(MOVEMENTS_PAGE_SIZE),
      });
      if (filters.search) params.set("search", filters.search);
      if (filters.locationId) params.set("locationId", filters.locationId);
      if (filters.type) params.set("type", filters.type);
      if (filters.from) params.set("from", `${filters.from}T00:00:00+03:00`);
      if (filters.to) params.set("to", `${filters.to}T23:59:59.999+03:00`);
      return apiClient.get(`/stock/movements?${params.toString()}`);
    },
    placeholderData: keepPreviousData,
  });
}
