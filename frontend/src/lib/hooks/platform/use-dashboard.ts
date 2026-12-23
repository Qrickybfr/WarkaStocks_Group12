"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { useMockArea } from "@/lib/api/flags";
import { mapDashboardSummaryDto } from "@/lib/api/mappers/reports";
import { queryKeys } from "@/lib/query-keys";
import {
  getTempOwnerDashboard,
  type OwnerDashboardData,
} from "@/lib/temp-store/store-api";

export function useOwnerDashboard(locationId?: string | null) {
  const isMockReports = useMockArea("REPORTS");

  return useQuery<OwnerDashboardData>({
    queryKey: [...queryKeys.dashboard, locationId ?? "all"],
    staleTime: 0,
    queryFn: async () => {
      if (isMockReports) return getTempOwnerDashboard(locationId);
      const params = new URLSearchParams();
      if (locationId) params.set("locationId", locationId);
      const qs = params.toString();
      const dto = await apiClient.get<Partial<OwnerDashboardData>>(
        `/dashboard/summary${qs ? `?${qs}` : ""}`,
      );
      return mapDashboardSummaryDto(dto);
    },
  });
}
