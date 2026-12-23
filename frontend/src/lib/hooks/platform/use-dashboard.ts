"use client";

import { useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys";
import {
  getTempOwnerDashboard,
  type OwnerDashboardData,
} from "@/lib/temp-store/store-api";

export function useOwnerDashboard(locationId?: string | null) {
  return useQuery<OwnerDashboardData>({
    queryKey: [...queryKeys.dashboard, locationId ?? "all"],
    queryFn: () => getTempOwnerDashboard(locationId),
  });
}

