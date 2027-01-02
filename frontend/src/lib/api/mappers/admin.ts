import type { AdminSummaryCounts } from "@/components/admin/AdminStatCards";
import type {
  ApprovalQueueStatus,
  BusinessApplicationRecord,
} from "@/types/admin";

export interface BackendBusinessApplicationDTO {
  id: string;
  businessId: string;
  applicationCode: string;
  submittedAt: string;
  status: "AWAITING_REVIEW" | "APPROVED" | "REJECTED" | "SUSPENDED";
  flagged: boolean;
  firstName: string;
  lastName: string;
  workEmail: string;
  countryCode: string;
  phoneNumber: string;
  corporateRole: string;
  legalCompanyName: string;
  companyWebsite: string | null;
  registeredAddress: string;
  city: string;
  country: string;
  tradeLicenseNumber: string | null;
  tradeLicenseExpiry: string | null;
  tradeLicenseFile: unknown | null;
  digitalSignature: string;
}

export interface BackendAdminBusinessListItemDTO {
  id: string;
  name: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED";
  phone: string | null;
  address: string | null;
  createdAt: string;
  deletionDate?: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  application: BackendBusinessApplicationDTO | null;
}

export interface BackendAdminDashboardDTO {
  counts: AdminSummaryCounts;
  applications: BackendBusinessApplicationDTO[];
  registrationsByDay: Array<{ date: string; count: number }>;
}

export interface BackendPasswordResetRequestDTO {
  id: string;
  requestCode: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  requestedAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
  reviewedAt: string | null;
  expiresAt: string | null;
  completedAt: string | null;
  note: string | null;
}

export interface BackendApprovePasswordResetResponseDTO {
  request: BackendPasswordResetRequestDTO;
  temporaryPassword: string;
  expiresAt: string;
}

export interface BackendChatMessageDTO {
  id: string;
  sender: "owner" | "admin";
  text: string;
  createdAt: string;
}

export interface BackendAdminChatThreadSummaryDTO {
  id: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  lastMessageAt: string;
  lastMessage: BackendChatMessageDTO | null;
}

export interface BackendAdminChatThreadDetailDTO {
  id: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  lastMessageAt: string;
  messages: BackendChatMessageDTO[];
}

export interface AdminDashboardData {
  counts: AdminSummaryCounts;
  applications: BusinessApplicationRecord[];
  registrationsByDay: Array<{ date: string; count: number }>;
}

export interface AdminPasswordResetRecord {
  id: string;
  requestCode: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  requestedAt: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "COMPLETED";
  reviewedAt: string | null;
  expiresAt: string | null;
  completedAt: string | null;
  note: string | null;
}

export interface AdminChatMessage {
  id: string;
  sender: "owner" | "admin";
  text: string;
  createdAt: string;
}

export interface AdminChatThreadSummary {
  id: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  lastMessageAt: string;
  lastMessage: AdminChatMessage | null;
}

export interface AdminChatThreadDetail {
  id: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  lastMessageAt: string;
  messages: AdminChatMessage[];
}

export function mapBusinessStatusToQueueStatus(
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "REJECTED",
): ApprovalQueueStatus {
  switch (status) {
    case "PENDING":
      return "AWAITING_REVIEW";
    case "ACTIVE":
      return "APPROVED";
    case "SUSPENDED":
      return "SUSPENDED";
    case "REJECTED":
      return "REJECTED";
  }
}

export function extractTradeLicenseUrl(file: unknown): string | null {
  if (!file) return null;
  if (typeof file === "string") {
    const trimmed = file.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (typeof file === "object") {
    const obj = file as Record<string, unknown>;
    if (typeof obj.url === "string" && obj.url.trim().length > 0) {
      return obj.url.trim();
    }
    if (typeof obj.name === "string" && obj.name.trim().length > 0) {
      return obj.name.trim();
    }
  }
  return null;
}

function splitName(fullName: string | null): { first: string; last: string } {
  const cleaned = (fullName ?? "").trim();
  if (!cleaned) return { first: "Business", last: "Owner" };
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return { first: parts[0], last: "" };
  return { first: parts[0], last: parts.slice(1).join(" ") };
}

export function mapApplicationDtoToRecord(
  app: BackendBusinessApplicationDTO,
  overrideStatus?: ApprovalQueueStatus,
): BusinessApplicationRecord {
  const tradeLicenseUrl = extractTradeLicenseUrl(app.tradeLicenseFile);
  return {
    id: app.businessId,
    applicationCode: app.applicationCode,
    submittedAt: app.submittedAt,
    submittedLabel: app.submittedAt,
    status: overrideStatus ?? app.status,
    flagged: app.flagged,
    firstName: app.firstName,
    lastName: app.lastName,
    workEmail: app.workEmail,
    countryCode: app.countryCode,
    phoneNumber: app.phoneNumber,
    corporateRole: app.corporateRole,
    legalCompanyName: app.legalCompanyName,
    companyWebsite: app.companyWebsite ?? undefined,
    registeredAddress: app.registeredAddress,
    city: app.city,
    country: app.country,
    tradeLicenseNumber: app.tradeLicenseNumber ?? undefined,
    tradeLicenseExpiry: app.tradeLicenseExpiry ?? undefined,
    tradeLicenseUrl,
    digitalSignature: app.digitalSignature,
  };
}

export function mapAdminBusinessToRecord(
  dto: BackendAdminBusinessListItemDTO,
): BusinessApplicationRecord {
  const mappedStatus = mapBusinessStatusToQueueStatus(dto.status);
  const account = {
    businessName: dto.name,
    deletionDate: dto.deletionDate ?? null,
  };
  if (dto.application) {
    return {
      ...mapApplicationDtoToRecord(dto.application, mappedStatus),
      ...account,
    };
  }
  const { first, last } = splitName(dto.ownerName);
  return {
    ...account,
    id: dto.id,
    applicationCode: `BIZ-${dto.id.slice(0, 6).toUpperCase()}`,
    submittedAt: dto.createdAt,
    submittedLabel: dto.createdAt,
    status: mappedStatus,
    flagged: false,
    firstName: first,
    lastName: last,
    workEmail: dto.ownerEmail ?? "",
    countryCode: "",
    phoneNumber: dto.phone ?? "",
    corporateRole: "Owner",
    legalCompanyName: dto.name,
    registeredAddress: dto.address ?? "",
    city: "",
    country: "",
    tradeLicenseUrl: null,
    digitalSignature: dto.ownerName ?? dto.name,
  };
}

export function mapAdminDashboardDto(
  dto: BackendAdminDashboardDTO,
): AdminDashboardData {
  return {
    counts: dto.counts,
    applications: dto.applications.map((app) => mapApplicationDtoToRecord(app)),
    registrationsByDay: dto.registrationsByDay,
  };
}

export function mapPasswordResetDto(
  dto: BackendPasswordResetRequestDTO,
): AdminPasswordResetRecord {
  return {
    id: dto.id,
    requestCode: dto.requestCode,
    businessName: dto.businessName,
    ownerName: dto.ownerName,
    ownerEmail: dto.ownerEmail,
    requestedAt: dto.requestedAt,
    status: dto.status,
    reviewedAt: dto.reviewedAt,
    expiresAt: dto.expiresAt,
    completedAt: dto.completedAt,
    note: dto.note,
  };
}

export function mapChatThreadSummaryDto(
  dto: BackendAdminChatThreadSummaryDTO,
): AdminChatThreadSummary {
  return {
    id: dto.id,
    businessName: dto.businessName,
    ownerName: dto.ownerName,
    ownerEmail: dto.ownerEmail,
    createdAt: dto.createdAt,
    lastMessageAt: dto.lastMessageAt,
    lastMessage: dto.lastMessage,
  };
}

export function mapChatThreadDetailDto(
  dto: BackendAdminChatThreadDetailDTO,
): AdminChatThreadDetail {
  return {
    id: dto.id,
    businessName: dto.businessName,
    ownerName: dto.ownerName,
    ownerEmail: dto.ownerEmail,
    createdAt: dto.createdAt,
    lastMessageAt: dto.lastMessageAt,
    messages: dto.messages,
  };
}
