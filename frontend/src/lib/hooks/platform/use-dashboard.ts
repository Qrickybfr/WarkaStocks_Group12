"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { mapDashboardSummaryDto } from "@/lib/api/mappers/reports";
import { queryKeys } from "@/lib/query-keys";
import type { OwnerDashboardData } from "@/types/reports";

export function useOwnerDashboard(filters?: {
  locationId?: string | null;
  enabled?: boolean;
}) {
  const locationId = filters?.locationId ?? null;
  const enabled = filters?.enabled ?? true;

  return useQuery<OwnerDashboardData>({
    queryKey: queryKeys.dashboardSummary({ locationId }),
    enabled,
    queryFn: async () => {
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
