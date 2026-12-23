"use client";

import { useQuery } from "@tanstack/react-query";
import type {
  BusinessReportData,
  BusinessReportDays,
} from "@/components/reports/buildBusinessReport";
import type { SalesReportData } from "@/components/reports/SalesReport";
import type { StockReportData } from "@/components/reports/StockReport";
import { apiClient } from "@/lib/api/client";
import { useMockArea } from "@/lib/api/flags";
import {
  mapBusinessReportDto,
  mapSalesReportDto,
  mapStockReportDto,
} from "@/lib/api/mappers/reports";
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
  const isMockReports = useMockArea("REPORTS");

  return useQuery<SalesReportData>({
    queryKey: queryKeys.report("sales", filters),
    queryFn: async () => {
      if (isMockReports) return getTempSalesReport(filters);
      const params = new URLSearchParams();
      if (filters.from) params.set("from", filters.from);
      if (filters.to) params.set("to", filters.to);
      if (filters.locationId) params.set("locationId", filters.locationId);
      const qs = params.toString();
      const dto = await apiClient.get<Partial<SalesReportData>>(
        `/reports/sales${qs ? `?${qs}` : ""}`,
      );
      return mapSalesReportDto(dto);
    },
  });
}

export function useStockReport(filters?: { locationId?: string | null }) {
  const isMockReports = useMockArea("REPORTS");

  return useQuery<StockReportData>({
    queryKey: queryKeys.report("stock", filters ?? {}),
    queryFn: async () => {
      if (isMockReports) return getTempStockReport(filters);
      const params = new URLSearchParams();
      if (filters?.locationId) params.set("locationId", filters.locationId);
      const qs = params.toString();
      const dto = await apiClient.get<Partial<StockReportData>>(
        `/reports/stock${qs ? `?${qs}` : ""}`,
      );
      return mapStockReportDto(dto);
    },
  });
}

export function useBusinessReport(filters: {
  days: BusinessReportDays;
  locationId?: string | null;
}) {
  const isMockReports = useMockArea("REPORTS");

  return useQuery<BusinessReportData>({
    queryKey: queryKeys.report("business", filters),
    queryFn: async () => {
      if (isMockReports) return getTempBusinessReport(filters);
      const params = new URLSearchParams({ days: String(filters.days) });
      if (filters.locationId) params.set("locationId", filters.locationId);
      const dto = await apiClient.get<Partial<BusinessReportData>>(
        `/reports/business?${params.toString()}`,
      );
      return mapBusinessReportDto(dto);
    },
  });
}
