"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approvePasswordResetRequestApi,
  fetchAdminChatThread,
  fetchAdminDashboard,
  fetchAllAdminBusinesses,
  fetchAllAdminChatThreads,
  fetchAllPasswordResetRequests,
  postAdminChatReply,
  rejectPasswordResetRequestApi,
  transitionAdminBusiness,
} from "@/lib/api/admin";
import { useMockArea } from "@/lib/api/flags";
import type {
  AdminChatThreadDetail,
  AdminChatThreadSummary,
  AdminDashboardData,
  AdminPasswordResetRecord,
} from "@/lib/api/mappers/admin";
import type { ApprovalQueueStatus } from "@/lib/business-applications-store";
import { queryKeys } from "@/lib/query-keys";
import {
  getTempAdminDashboard,
  listTempApplications,
  updateTempBusinessApproval,
} from "@/lib/temp-store/store-api";

export type BusinessTransitionAction =
  | "approve"
  | "reject"
  | "suspend"
  | "reactivate";

function actionToMockStatus(
  action: BusinessTransitionAction,
): ApprovalQueueStatus {
  switch (action) {
    case "approve":
    case "reactivate":
      return "APPROVED";
    case "reject":
      return "REJECTED";
    case "suspend":
      return "SUSPENDED";
  }
}

export function useAdminDashboard() {
  const isMockAdmin = useMockArea("ADMIN");
  return useQuery<AdminDashboardData>({
    queryKey: queryKeys.adminDashboard,
    queryFn: async () => {
      if (isMockAdmin) {
        const mock = await getTempAdminDashboard();
        return {
          ...mock,
          registrationsByDay: [],
        };
      }
      return fetchAdminDashboard();
    },
  });
}

export function useAdminApplications() {
  const isMockAdmin = useMockArea("ADMIN");
  return useQuery({
    queryKey: queryKeys.adminApprovals,
    queryFn: () =>
      isMockAdmin ? listTempApplications() : fetchAllAdminBusinesses(),
  });
}

export function useAdminBusinesses() {
  const isMockAdmin = useMockArea("ADMIN");
  return useQuery({
    queryKey: queryKeys.adminBusinesses,
    queryFn: () =>
      isMockAdmin ? listTempApplications() : fetchAllAdminBusinesses(),
  });
}

export function useUpdateBusinessApproval() {
  const isMockAdmin = useMockArea("ADMIN");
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
      if (isMockAdmin) {
        const targetStatus =
          status ?? (action ? actionToMockStatus(action) : "APPROVED");
        return updateTempBusinessApproval(id, targetStatus);
      }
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

export function useAdminPasswordResets() {
  const isMockAdmin = useMockArea("ADMIN");
  return useQuery<AdminPasswordResetRecord[]>({
    queryKey: queryKeys.adminPasswordResets,
    queryFn: () => fetchAllPasswordResetRequests(),
    enabled: !isMockAdmin,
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
  const isMockAdmin = useMockArea("ADMIN");
  return useQuery<AdminChatThreadSummary[]>({
    queryKey: queryKeys.adminMessages,
    queryFn: () => fetchAllAdminChatThreads(),
    enabled: !isMockAdmin,
    refetchInterval,
  });
}

export function useAdminChatThread(
  id: string | null,
  refetchInterval: number | false = false,
) {
  const isMockAdmin = useMockArea("ADMIN");
  return useQuery<AdminChatThreadDetail>({
    queryKey: queryKeys.adminMessageThread(id ?? ""),
    queryFn: () => fetchAdminChatThread(id!),
    enabled: !isMockAdmin && Boolean(id),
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
