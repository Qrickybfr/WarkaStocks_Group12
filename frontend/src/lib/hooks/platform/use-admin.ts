"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ApprovalQueueStatus } from "@/lib/business-applications-store";
import { queryKeys } from "@/lib/query-keys";
import {
  getTempAdminDashboard,
  listTempApplications,
  listTempBusinesses,
  updateTempBusinessApproval,
} from "@/lib/temp-store/store-api";

export function useAdminDashboard() {
  return useQuery({
    queryKey: queryKeys.adminDashboard,
    queryFn: () => getTempAdminDashboard(),
  });
}

export function useAdminApplications() {
  return useQuery({
    queryKey: queryKeys.adminApprovals,
    queryFn: () => listTempApplications(),
  });
}

export function useAdminBusinesses() {
  return useQuery({
    queryKey: queryKeys.adminBusinesses,
    queryFn: () => listTempBusinesses(),
  });
}

export function useUpdateBusinessApproval() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: ApprovalQueueStatus;
    }) => updateTempBusinessApproval(id, status),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminApprovals }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminBusinesses }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
      ]);
    },
  });
}

