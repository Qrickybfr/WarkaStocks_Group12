"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { queryKeys } from "@/lib/query-keys";

export interface NotificationItem {
  id: string;
  type: "OUT_OF_STOCK" | "LOW_STOCK" | "OVERDUE_DELIVERY";
  title: string;
  detail: string;
  href: string;
}

export function useNotifications(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.notifications,
    enabled,
    staleTime: 60 * 1000,
    queryFn: () =>
      apiClient.get<{ items: NotificationItem[]; total: number }>(
        "/dashboard/notifications",
        { suppressErrorToast: true },
      ),
  });
}
