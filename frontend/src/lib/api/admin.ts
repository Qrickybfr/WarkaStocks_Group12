import { apiClient } from "./client";
import {
  mapAdminBusinessToRecord,
  mapAdminDashboardDto,
  mapChatThreadDetailDto,
  mapChatThreadSummaryDto,
  mapPasswordResetDto,
  type AdminChatMessage,
  type AdminChatThreadDetail,
  type AdminChatThreadSummary,
  type AdminDashboardData,
  type AdminPasswordResetRecord,
  type BackendAdminBusinessListItemDTO,
  type BackendAdminChatThreadDetailDTO,
  type BackendAdminChatThreadSummaryDTO,
  type BackendAdminDashboardDTO,
  type BackendApprovePasswordResetResponseDTO,
  type BackendChatMessageDTO,
  type BackendPasswordResetRequestDTO,
} from "./mappers/admin";
import type { BusinessApplicationRecord } from "@/types/admin";

interface PaginatedResponse<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

const MAX_PAGE_SIZE = 500;

async function fetchAllPages<T>(
  fetchPage: (page: number, pageSize: number) => Promise<PaginatedResponse<T>>,
): Promise<T[]> {
  const all: T[] = [];
  let page = 1;
  while (true) {
    const res = await fetchPage(page, MAX_PAGE_SIZE);
    all.push(...res.items);
    if (all.length >= res.total || res.items.length === 0) {
      break;
    }
    page += 1;
  }
  return all;
}

export async function fetchAdminDashboard(): Promise<AdminDashboardData> {
  const dto = await apiClient.get<BackendAdminDashboardDTO>("/admin/dashboard");
  return mapAdminDashboardDto(dto);
}

export async function fetchAllAdminBusinesses(
  status?: "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED",
): Promise<BusinessApplicationRecord[]> {
  const items = await fetchAllPages<BackendAdminBusinessListItemDTO>(
    (page, pageSize) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (status) params.set("status", status);
      return apiClient.get<PaginatedResponse<BackendAdminBusinessListItemDTO>>(
        `/admin/businesses?${params.toString()}`,
      );
    },
  );
  return items.map(mapAdminBusinessToRecord);
}

export async function transitionAdminBusiness(
  id: string,
  action: "approve" | "reject" | "suspend" | "reactivate",
): Promise<void> {
  await apiClient.post(`/admin/businesses/${encodeURIComponent(id)}/${action}`);
}

/** Ends an account. The business name must be typed again to confirm. */
export async function closeAdminBusiness(
  id: string,
  confirmName: string,
): Promise<void> {
  await apiClient.post(`/admin/businesses/${encodeURIComponent(id)}/close`, {
    confirmName,
  });
}

export async function fetchAllPasswordResetRequests(
  status?: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED",
): Promise<AdminPasswordResetRecord[]> {
  const items = await fetchAllPages<BackendPasswordResetRequestDTO>(
    (page, pageSize) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      if (status) params.set("status", status);
      return apiClient.get<PaginatedResponse<BackendPasswordResetRequestDTO>>(
        `/admin/password-reset-requests?${params.toString()}`,
      );
    },
  );
  return items.map(mapPasswordResetDto);
}

export async function approvePasswordResetRequestApi(
  id: string,
): Promise<{
  request: AdminPasswordResetRecord;
  temporaryPassword: string;
  expiresAt: string;
}> {
  const res = await apiClient.post<BackendApprovePasswordResetResponseDTO>(
    `/admin/password-reset-requests/${encodeURIComponent(id)}/approve`,
  );
  return {
    request: mapPasswordResetDto(res.request),
    temporaryPassword: res.temporaryPassword,
    expiresAt: res.expiresAt,
  };
}

export async function rejectPasswordResetRequestApi(
  id: string,
  note?: string,
): Promise<AdminPasswordResetRecord> {
  const trimmed = note?.trim();
  const res = await apiClient.post<BackendPasswordResetRequestDTO>(
    `/admin/password-reset-requests/${encodeURIComponent(id)}/reject`,
    trimmed ? { note: trimmed } : {},
  );
  return mapPasswordResetDto(res);
}

export async function fetchAllAdminChatThreads(): Promise<
  AdminChatThreadSummary[]
> {
  const items = await fetchAllPages<BackendAdminChatThreadSummaryDTO>(
    (page, pageSize) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });
      return apiClient.get<PaginatedResponse<BackendAdminChatThreadSummaryDTO>>(
        `/admin/chat/threads?${params.toString()}`,
      );
    },
  );
  return items.map(mapChatThreadSummaryDto);
}

export async function fetchAdminChatThread(
  id: string,
): Promise<AdminChatThreadDetail> {
  const dto = await apiClient.get<BackendAdminChatThreadDetailDTO>(
    `/admin/chat/threads/${encodeURIComponent(id)}`,
  );
  return mapChatThreadDetailDto(dto);
}

export async function postAdminChatReply(
  id: string,
  text: string,
): Promise<AdminChatMessage> {
  return apiClient.post<BackendChatMessageDTO>(
    `/admin/chat/threads/${encodeURIComponent(id)}/messages`,
    { text: text.trim() },
  );
}
