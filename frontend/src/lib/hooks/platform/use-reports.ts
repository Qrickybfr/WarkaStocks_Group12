"use client";

import { useQuery } from "@tanstack/react-query";
import type { BusinessReportData } from "@/components/reports/buildBusinessReport";
import type { PurchaseReportData } from "@/components/reports/PurchaseReport";
import type { SalesReportData } from "@/components/reports/SalesReport";
import type { StockReportData } from "@/components/reports/StockReport";
import { apiClient } from "@/lib/api/client";
import {
  mapBusinessReportDto,
  mapPurchaseReportDto,
  mapSalesReportDto,
  mapStockReportDto,
} from "@/lib/api/mappers/reports";
import { queryKeys } from "@/lib/query-keys";

export function useSalesReport(filters: {
  from: string;
  to: string;
  locationId?: string | null;
  enabled?: boolean;
}) {
  const { from, to, locationId, enabled = true } = filters;

  return useQuery<SalesReportData>({
    queryKey: queryKeys.report("sales", { from, to, locationId }),
    enabled: enabled && Boolean(from && to),
    queryFn: async () => {
      const params = new URLSearchParams({ from, to });
      if (locationId) params.set("locationId", locationId);
      const dto = await apiClient.get<Partial<SalesReportData>>(
        `/reports/sales?${params.toString()}`,
      );
      return mapSalesReportDto(dto);
    },
  });
}

export function usePurchaseReport(filters: {
  from: string;
  to: string;
  locationId?: string | null;
  enabled?: boolean;
}) {
  const { from, to, locationId, enabled = true } = filters;

  return useQuery<PurchaseReportData>({
    queryKey: queryKeys.report("purchases", { from, to, locationId }),
    enabled: enabled && Boolean(from && to),
    queryFn: async () => {
      const params = new URLSearchParams({ from, to });
      if (locationId) params.set("locationId", locationId);
      const dto = await apiClient.get<Partial<PurchaseReportData>>(
        `/reports/purchases?${params.toString()}`,
      );
      return mapPurchaseReportDto(dto);
    },
  });
}

export function useStockReport(filters?: {
  locationId?: string | null;
  enabled?: boolean;
}) {
  const locationId = filters?.locationId ?? null;
  const enabled = filters?.enabled ?? true;

  return useQuery<StockReportData>({
    queryKey: queryKeys.report("stock", { locationId }),
    enabled,
    queryFn: async () => {
      const params = new URLSearchParams();
      if (locationId) params.set("locationId", locationId);
      const qs = params.toString();
      const dto = await apiClient.get<Partial<StockReportData>>(
        `/reports/stock${qs ? `?${qs}` : ""}`,
      );
      return mapStockReportDto(dto);
    },
  });
}

export function useBusinessReport(filters: {
  days: 7 | 30 | 90;
  locationId?: string | null;
  enabled?: boolean;
}) {
  const { days, locationId, enabled = true } = filters;

  return useQuery<BusinessReportData>({
    queryKey: queryKeys.report("business", { days, locationId }),
    enabled,
    queryFn: async () => {
      const params = new URLSearchParams({ days: String(days) });
      if (locationId) params.set("locationId", locationId);
      const dto = await apiClient.get<Partial<BusinessReportData>>(
        `/reports/business?${params.toString()}`,
      );
      return mapBusinessReportDto(dto);
    },
  });
}
