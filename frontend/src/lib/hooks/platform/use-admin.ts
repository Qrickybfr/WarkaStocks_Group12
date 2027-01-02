"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approvePasswordResetRequestApi,
  closeAdminBusiness,
  fetchAdminChatThread,
  fetchAdminDashboard,
  fetchAllAdminBusinesses,
  fetchAllAdminChatThreads,
  fetchAllPasswordResetRequests,
  postAdminChatReply,
  rejectPasswordResetRequestApi,
  transitionAdminBusiness,
} from "@/lib/api/admin";
import type {
  AdminChatThreadDetail,
  AdminChatThreadSummary,
  AdminDashboardData,
  AdminPasswordResetRecord,
} from "@/lib/api/mappers/admin";
import type { ApprovalQueueStatus } from "@/types/admin";
import { queryKeys } from "@/lib/query-keys";

export type BusinessTransitionAction =
  | "approve"
  | "reject"
  | "suspend"
  | "reactivate";

export function useAdminDashboard() {
  return useQuery<AdminDashboardData>({
    queryKey: queryKeys.adminDashboard,
    queryFn: () => fetchAdminDashboard(),
  });
}

export function useAdminApplications() {
  return useQuery({
    queryKey: queryKeys.adminApprovals,
    queryFn: () => fetchAllAdminBusinesses(),
  });
}

export function useAdminBusinesses() {
  return useQuery({
    queryKey: queryKeys.adminBusinesses,
    queryFn: () => fetchAllAdminBusinesses(),
  });
}

export function useUpdateBusinessApproval() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      action,
      status,
    }: {
      id: string;
      action?: BusinessTransitionAction;
      status?: ApprovalQueueStatus;
    }) => {
      const resolvedAction: BusinessTransitionAction =
        action ??
        (status === "REJECTED"
          ? "reject"
          : status === "SUSPENDED"
            ? "suspend"
            : "approve");
      return transitionAdminBusiness(id, resolvedAction);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminApprovals }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminBusinesses }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
      ]);
    },
  });
}

export function useCloseBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, confirmName }: { id: string; confirmName: string }) =>
      closeAdminBusiness(id, confirmName),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminApprovals }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminBusinesses }),
        queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard }),
      ]);
    },
  });
}

export function useAdminPasswordResets() {
  return useQuery<AdminPasswordResetRecord[]>({
    queryKey: queryKeys.adminPasswordResets,
    queryFn: () => fetchAllPasswordResetRequests(),
  });
}

export function useApprovePasswordReset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => approvePasswordResetRequestApi(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.adminPasswordResets,
      });
    },
  });
}

export function useRejectPasswordReset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      rejectPasswordResetRequestApi(id, note),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.adminPasswordResets,
      });
    },
  });
}

export function useAdminChatThreads(refetchInterval: number | false = false) {
  return useQuery<AdminChatThreadSummary[]>({
    queryKey: queryKeys.adminMessages,
    queryFn: () => fetchAllAdminChatThreads(),
    refetchInterval,
  });
}

export function useAdminChatThread(
  id: string | null,
  refetchInterval: number | false = false,
) {
  return useQuery<AdminChatThreadDetail>({
    queryKey: queryKeys.adminMessageThread(id ?? ""),
    queryFn: () => fetchAdminChatThread(id!),
    enabled: Boolean(id),
    refetchInterval,
  });
}

export function useSendAdminChatReply() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) =>
      postAdminChatReply(id, text),
    onSuccess: async (_msg, vars) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.adminMessages }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.adminMessageThread(vars.id),
        }),
      ]);
    },
  });
}
