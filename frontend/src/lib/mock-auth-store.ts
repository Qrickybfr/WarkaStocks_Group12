// MOCK SERVICE: Frontend-only password reset & temporary credential simulation.
// Replace every function in this module with real authenticated backend API
// calls when the backend is ready.
//
// SECURITY NOTES:
// - Never log temporary passwords, place them in URLs, or embed them in toast notifications.
// - Real password generation, hashing (Argon2/bcrypt), expiry enforcement,
//   tenant authorization, and email/SMS delivery MUST run server-side.

import { loadApplications } from "@/lib/business-applications-store";
import type {
  PasswordResetRequest,
  PasswordResetRequestStatus,
  Role,
} from "@/types/platform";

export const ONE_HOUR_MS = 60 * 60 * 1000;
export const CURRENT_OWNER_BUSINESS_ID = "biz-addis-trading";

const RESET_REQUESTS_KEY = "warka_owner_password_resets_v1";
const TEMP_CREDENTIALS_KEY = "warka_temp_credentials_v1";
const PENDING_TEMP_EMAIL_KEY = "warka_pending_temp_email";
const AUTH_STORE_EVENT = "warka-mock-auth-change";

interface TempCredentialRecord {
  email: string;
  userId: string;
  businessId: string;
  role: Role;
  tempPassword: string; // MOCK ONLY: real backend stores a salted hash, never plaintext
  expiresAt?: string; // 1-hour limit applies to Business Owner resets only
  mustChangePassword?: boolean; // true for owner temp resets; false for staff
  used: boolean;
  resetRequestId?: string;
}

const INITIAL_RESET_REQUESTS: PasswordResetRequest[] = [
  {
    id: "pwr-1",
    requestCode: "#PWR-2026-104",
    businessId: "biz-addis-trading",
    businessName: "Addis Trading & Distribution PLC",
    ownerName: "Dawit Bekele",
    ownerEmail: "dawit@addistrading.et",
    requestedAt: "2026-12-18T18:10:00Z",
    status: "PENDING",
    note: "Owner requested password reset via Forgot Password page.",
  },
  {
    id: "pwr-2",
    requestCode: "#PWR-2026-103",
    businessId: "biz-ethio-industrial",
    businessName: "Ethio Industrial Supplies Ltd",
    ownerName: "Yohannes Alemu",
    ownerEmail: "y.alemu@ethioindustrial.com",
    requestedAt: "2026-12-18T11:25:00Z",
    status: "APPROVED",
    reviewedAt: "2026-12-18T11:40:00Z",
    expiresAt: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
    note: "Identity verified by Super Admin. Awaiting owner password change.",
  },
  {
    id: "pwr-3",
    requestCode: "#PWR-2026-102",
    businessId: "biz-sheger-pharma",
    businessName: "Sheger Pharmaceuticals S.C.",
    ownerName: "Hanna Girma",
    ownerEmail: "hgirma@shegerpharma.et",
    requestedAt: "2026-12-16T09:15:00Z",
    status: "COMPLETED",
    reviewedAt: "2026-12-16T09:45:00Z",
    completedAt: "2026-12-16T10:12:00Z",
  },
  {
    id: "pwr-4",
    requestCode: "#PWR-2026-101",
    businessId: "biz-gonder-market",
    businessName: "Gonder Market Traders Assoc.",
    ownerName: "Mulugeta Tadesse",
    ownerEmail: "mulugeta@gondermarket.et",
    requestedAt: "2026-12-15T14:00:00Z",
    status: "REJECTED",
    reviewedAt: "2026-12-15T14:50:00Z",
    note: "Business account currently suspended — verify standing first.",
  },
  {
    id: "pwr-5",
    requestCode: "#PWR-2026-099",
    businessId: "biz-ethio-industrial",
    businessName: "Ethio Industrial Supplies Ltd",
    ownerName: "Yohannes Alemu",
    ownerEmail: "y.alemu@ethioindustrial.com",
    requestedAt: "2026-12-12T08:00:00Z",
    status: "EXPIRED",
    reviewedAt: "2026-12-12T08:15:00Z",
    expiresAt: "2026-12-12T09:15:00Z",
    note: "Temporary password expired after 1 hour without being used.",
  },
];

let cachedRequestsRaw: string | null = null;
let cachedRequests: PasswordResetRequest[] = INITIAL_RESET_REQUESTS;

function emitStoreChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AUTH_STORE_EVENT));
  }
}

export function subscribeMockAuthStore(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(AUTH_STORE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(AUTH_STORE_EVENT, handler);
  };
}

export function getServerResetRequestsSnapshot(): PasswordResetRequest[] {
  return INITIAL_RESET_REQUESTS;
}

function normalizeStatuses(records: PasswordResetRequest[]): PasswordResetRequest[] {
  const now = Date.now();
  return records.map((record) => {
    if (
      record.status === "APPROVED" &&
      record.expiresAt &&
      Date.parse(record.expiresAt) < now
    ) {
      return { ...record, status: "EXPIRED" as PasswordResetRequestStatus };
    }
    return record;
  });
}

export function loadResetRequests(): PasswordResetRequest[] {
  if (typeof window === "undefined") return INITIAL_RESET_REQUESTS;
  try {
    const raw = localStorage.getItem(RESET_REQUESTS_KEY);
    if (!raw) {
      const normalized = normalizeStatuses(INITIAL_RESET_REQUESTS);
      cachedRequestsRaw = null;
      cachedRequests = normalized;
      return normalized;
    }
    if (raw === cachedRequestsRaw) return cachedRequests;
    const parsed = JSON.parse(raw) as PasswordResetRequest[];
    if (Array.isArray(parsed)) {
      cachedRequestsRaw = raw;
      cachedRequests = normalizeStatuses(parsed);
      return cachedRequests;
    }
    return INITIAL_RESET_REQUESTS;
  } catch {
    return INITIAL_RESET_REQUESTS;
  }
}

function saveResetRequests(records: PasswordResetRequest[]) {
  if (typeof window === "undefined") return;
  try {
    const normalized = normalizeStatuses(records);
    const serialized = JSON.stringify(normalized);
    cachedRequestsRaw = serialized;
    cachedRequests = normalized;
    localStorage.setItem(RESET_REQUESTS_KEY, serialized);
    emitStoreChange();
  } catch {
    // ignore storage errors
  }
}

function loadTempCredentials(): TempCredentialRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(TEMP_CREDENTIALS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TempCredentialRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveTempCredentials(records: TempCredentialRecord[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TEMP_CREDENTIALS_KEY, JSON.stringify(records));
    emitStoreChange();
  } catch {
    // ignore storage errors
  }
}

export function generateSecureTempPassword(length = 14): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#$%^&*_-+=";
  const all = upper + lower + digits + symbols;

  const bytes = new Uint32Array(length);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    throw new Error("Secure random generator is unavailable in this environment.");
  }

  // Guarantee at least one char from every policy class
  const chars = [
    upper[bytes[0] % upper.length],
    lower[bytes[1] % lower.length],
    digits[bytes[2] % digits.length],
    symbols[bytes[3] % symbols.length],
  ];

  for (let i = 4; i < length; i++) {
    chars.push(all[bytes[i] % all.length]);
  }

  // Fisher-Yates shuffle using crypto values
  const shuffleBytes = new Uint32Array(chars.length);
  window.crypto.getRandomValues(shuffleBytes);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = shuffleBytes[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join("");
}

export function createOwnerResetRequest(email: string): PasswordResetRequest {
  const normalizedEmail = email.trim().toLowerCase();
  const applications = loadApplications();
  const matched = applications.find(
    (app) => app.workEmail.toLowerCase() === normalizedEmail,
  );

  const current = loadResetRequests();
  const nextNumber = 105 + current.length;
  const record: PasswordResetRequest = {
    id: `pwr-${Date.now()}`,
    requestCode: `#PWR-${new Date().getFullYear()}-${nextNumber}`,
    businessId: matched?.id ?? "unknown-business",
    businessName: matched?.legalCompanyName ?? "Unverified Business Email",
    ownerName: matched
      ? `${matched.firstName} ${matched.lastName}`.trim()
      : "Account Owner (Pending Verification)",
    ownerEmail: normalizedEmail,
    requestedAt: new Date().toISOString(),
    status: "PENDING",
    note: matched
      ? "Submitted via Business Owner Forgot Password page."
      : "Email not matched to an active mock record — requires manual identity check.",
  };

  saveResetRequests([record, ...current]);
  return record;
}

export function approveOwnerResetRequest(requestId: string): {
  request: PasswordResetRequest;
} {
  const current = loadResetRequests();
  const target = current.find((r) => r.id === requestId);
  if (!target) throw new Error("Password reset request not found.");
  if (target.status !== "PENDING") {
    throw new Error("Only pending requests can be approved.");
  }

  const updatedRecord: PasswordResetRequest = {
    ...target,
    status: "APPROVED",
    reviewedAt: new Date().toISOString(),
    note: "Approved by Super Admin. Ready to generate temporary password.",
  };

  saveResetRequests(
    current.map((r) => (r.id === requestId ? updatedRecord : r)),
  );
  return { request: updatedRecord };
}

export function generateOwnerTempPasswordForRequest(requestId: string): {
  request: PasswordResetRequest;
  tempPassword: string;
  expiresAt: string;
} {
  const current = loadResetRequests();
  const target = current.find((r) => r.id === requestId);
  if (!target) throw new Error("Password reset request not found.");
  if (target.status !== "APPROVED" && target.status !== "EXPIRED") {
    throw new Error(
      "Request must be approved by a Super Admin before generating a temporary password.",
    );
  }

  const tempPassword = generateSecureTempPassword(14);
  const expiresAt = new Date(Date.now() + ONE_HOUR_MS).toISOString();

  const updatedRecord: PasswordResetRequest = {
    ...target,
    status: "APPROVED",
    expiresAt,
    note: "Temporary password generated (expires in 1 hour). Must be changed on next login.",
  };

  saveResetRequests(
    current.map((r) => (r.id === requestId ? updatedRecord : r)),
  );

  // Invalidate any previous temp credential for this owner email
  const creds = loadTempCredentials().filter(
    (c) => c.email !== target.ownerEmail.toLowerCase(),
  );
  saveTempCredentials([
    ...creds,
    {
      email: target.ownerEmail.toLowerCase(),
      userId: `owner-${target.businessId}`,
      businessId: target.businessId,
      role: "BUSINESS_ADMIN",
      tempPassword,
      expiresAt,
      mustChangePassword: true,
      used: false,
      resetRequestId: target.id,
    },
  ]);

  return { request: updatedRecord, tempPassword, expiresAt };
}

export function rejectOwnerResetRequest(requestId: string): PasswordResetRequest {
  const current = loadResetRequests();
  const target = current.find((r) => r.id === requestId);
  if (!target) throw new Error("Password reset request not found.");
  if (target.status !== "PENDING") {
    throw new Error("Only pending requests can be rejected.");
  }

  const updatedRecord: PasswordResetRequest = {
    ...target,
    status: "REJECTED",
    reviewedAt: new Date().toISOString(),
    note: "Rejected by Super Admin during identity verification.",
  };

  saveResetRequests(
    current.map((r) => (r.id === requestId ? updatedRecord : r)),
  );
  return updatedRecord;
}

export function resetStaffPasswordMock(params: {
  staffId: string;
  staffEmail: string;
  staffRole: Extract<Role, "STOREKEEPER" | "SALES_REP">;
  businessId: string;
  requesterBusinessId: string;
}): { tempPassword: string } {
  // Enforce business ownership / tenant isolation
  if (params.businessId !== params.requesterBusinessId) {
    throw new Error(
      "Unauthorized: you can only reset passwords for staff belonging to your own business.",
    );
  }

  const tempPassword = generateSecureTempPassword(14);
  const email = params.staffEmail.trim().toLowerCase();

  // Replace any prior password — never expose or return previous password.
  // Staff passwords do NOT have a 1-hour expiration and do not force self-service change,
  // because staff cannot change their own passwords.
  const existing = loadTempCredentials().filter((c) => c.email !== email);
  saveTempCredentials([
    ...existing,
    {
      email,
      userId: params.staffId,
      businessId: params.businessId,
      role: params.staffRole,
      tempPassword,
      mustChangePassword: false,
      used: false,
    },
  ]);

  return { tempPassword };
}

export type TempLoginCheckResult =
  | { kind: "not_found" }
  | { kind: "invalid" }
  | { kind: "expired"; role: Role }
  | {
      kind: "valid";
      role: Role;
      email: string;
      mustChangePassword: boolean;
      expiresAt?: string;
    };

export function verifyMockTempPasswordLogin(
  email: string,
  password: string,
): TempLoginCheckResult {
  const normalizedEmail = email.trim().toLowerCase();
  const creds = loadTempCredentials();
  const record = creds.find((c) => c.email === normalizedEmail && !c.used);

  if (!record) return { kind: "not_found" };
  if (record.tempPassword !== password) return { kind: "invalid" };

  // 1-hour expiration and forced password change apply to Business Owner resets only.
  const isOwnerReset = record.role === "BUSINESS_ADMIN";
  const mustChangePassword = isOwnerReset
    ? (record.mustChangePassword ?? true)
    : false;

  if (
    isOwnerReset &&
    record.expiresAt &&
    Date.now() > Date.parse(record.expiresAt)
  ) {
    // Mark linked owner reset request as EXPIRED if applicable
    if (record.resetRequestId) {
      const reqs = loadResetRequests();
      saveResetRequests(
        reqs.map((r) =>
          r.id === record.resetRequestId ? { ...r, status: "EXPIRED" } : r,
        ),
      );
    }
    return { kind: "expired", role: record.role };
  }

  return {
    kind: "valid",
    role: record.role,
    email: record.email,
    mustChangePassword,
    expiresAt: isOwnerReset ? record.expiresAt : undefined,
  };
}

export function setPendingTempEmail(email: string | null) {
  if (typeof window === "undefined") return;
  try {
    if (email) {
      sessionStorage.setItem(PENDING_TEMP_EMAIL_KEY, email.trim().toLowerCase());
    } else {
      sessionStorage.removeItem(PENDING_TEMP_EMAIL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getPendingTempEmail(): string {
  if (typeof window === "undefined") return "";
  try {
    return sessionStorage.getItem(PENDING_TEMP_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function completeForcedPasswordChange(params: {
  email: string;
  currentTempPassword: string;
}): { ok: true; role: Role } | { ok: false; error: string } {
  const normalizedEmail = params.email.trim().toLowerCase();
  const creds = loadTempCredentials();
  const idx = creds.findIndex((c) => c.email === normalizedEmail && !c.used);

  if (idx === -1) {
    return {
      ok: false,
      error:
        "No active temporary password was found for this email. Request a new password reset.",
    };
  }

  const record = creds[idx];
  if (record.role !== "BUSINESS_ADMIN") {
    return {
      ok: false,
      error:
        "Staff members cannot change their own password. Ask your Business Owner to reset it from Settings → Staff & Access.",
    };
  }

  if (record.tempPassword !== params.currentTempPassword) {
    return {
      ok: false,
      error: "The temporary password you entered is incorrect.",
    };
  }

  if (record.expiresAt && Date.now() > Date.parse(record.expiresAt)) {
    if (record.resetRequestId) {
      const reqs = loadResetRequests();
      saveResetRequests(
        reqs.map((r) =>
          r.id === record.resetRequestId ? { ...r, status: "EXPIRED" } : r,
        ),
      );
    }
    return {
      ok: false,
      error:
        "This temporary password has expired (valid for 1 hour). Please request a new password reset.",
    };
  }

  // Invalidate temporary password immediately after successful change
  const updatedCreds = creds.map((c, i) =>
    i === idx ? { ...c, used: true } : c,
  );
  saveTempCredentials(updatedCreds);

  // Mark linked Business Owner reset request as COMPLETED
  if (record.resetRequestId) {
    const reqs = loadResetRequests();
    saveResetRequests(
      reqs.map((r) =>
        r.id === record.resetRequestId
          ? {
              ...r,
              status: "COMPLETED",
              completedAt: new Date().toISOString(),
              note: "Owner changed password and regained dashboard access.",
            }
          : r,
      ),
    );
  }

  setPendingTempEmail(null);
  return { ok: true, role: record.role };
}

export function getPendingResetRequestCount(): number {
  return loadResetRequests().filter((r) => r.status === "PENDING").length;
}
