import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import {
  extractSessionUserKey,
  parseSessionPayload,
  toRegisterBusinessPayload,
} from "@/lib/api/mappers/auth";
import { getErrorMessage } from "@/lib/errors";
import { createOwnerResetRequest, completeForcedPasswordChange } from "@/lib/mock-auth-store";
import {
  fetchTempSession,
  loginTempAuth,
  logoutTempAuth,
  registerTempBusiness,
  switchTempActiveRole,
  syncRealSessionToTempBridge,
} from "@/lib/temp-store/session-store";
import { changeTempOwnerPassword } from "@/lib/temp-store/store-api";
import type {
  AuthSession,
  BusinessRegistrationData,
  Role,
} from "@/types/platform";

const ACTIVE_BRANCH_STORAGE_KEY = "warka-active-branch";

interface StoredBranchState {
  userKey: string | null;
  locationId: string | null;
}

function readStoredBranch(): StoredBranchState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBranchState>;
    return {
      userKey: typeof parsed.userKey === "string" ? parsed.userKey : null,
      locationId: typeof parsed.locationId === "string" ? parsed.locationId : null,
    };
  } catch {
    return null;
  }
}

function writeStoredBranch(state: StoredBranchState | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!state || !state.locationId) {
      window.sessionStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export class AuthApiError extends Error {
  code: string | null;
  requestId?: string;

  constructor(
    message: string,
    code: string | null = null,
    requestId?: string,
  ) {
    super(message);
    this.name = "AuthApiError";
    this.code = code;
    this.requestId = requestId;
  }
}

function getApiBaseUrl(): string | null {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  return apiUrl ? apiUrl.replace(/\/$/, "") : null;
}

function toAuthApiError(payload: unknown): AuthApiError {
  if (payload instanceof AuthApiError) return payload;
  if (payload instanceof ApiError) {
    const base =
      payload.message?.trim() ||
      getErrorMessage({ error: { code: payload.code } });
    const msg =
      payload.requestId && !base.includes(payload.requestId)
        ? `${base} (Report id: ${payload.requestId})`
        : base;
    return new AuthApiError(msg, payload.code, payload.requestId);
  }
  const record =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : null;
  const nested =
    record?.error && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : record;
  const code = nested && typeof nested.code === "string" ? nested.code : null;
  const requestId =
    record && typeof record.requestId === "string"
      ? record.requestId
      : nested && typeof nested.requestId === "string"
        ? nested.requestId
        : undefined;
  const base =
    nested && typeof nested.message === "string" && nested.message
      ? nested.message
      : getErrorMessage(payload);
  const message =
    requestId && !base.includes(requestId)
      ? `${base} (Report id: ${requestId})`
      : base;
  return new AuthApiError(message, code, requestId);
}

export async function loginWithCredentials(input: {
  email: string;
  password: string;
  rememberDevice?: boolean;
  role?: Role | null;
}): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    try {
      await loginTempAuth({
        email: input.email,
        password: input.password,
        selectedRole: input.role,
      });
      return;
    } catch (err) {
      throw toAuthApiError(err);
    }
  }

  const body: {
    email: string;
    password: string;
    rememberDevice?: boolean;
    role?: "STOREKEEPER" | "SALES_REP";
  } = {
    email: input.email,
    password: input.password,
    rememberDevice: input.rememberDevice,
  };

  if (input.role === "STOREKEEPER" || input.role === "SALES_REP") {
    body.role = input.role;
  }

  try {
    await apiClient.post("/auth/login", body, {
      skipAuthRedirect: true,
      suppressErrorToast: true,
    });
  } catch (err) {
    throw toAuthApiError(err);
  }

  await fetchCurrentSession();
}

export async function fetchCurrentSession(): Promise<AuthSession | null> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    return fetchTempSession();
  }

  try {
    const json = await apiClient.get<unknown>("/auth/me", {
      skipAuthRedirect: true,
      suppressErrorToast: true,
      cache: "no-store",
    });

    const session = parseSessionPayload(json);
    if (!session) {
      writeStoredBranch(null);
      syncRealSessionToTempBridge(null);
      return null;
    }

    const userKey = extractSessionUserKey(json);
    const stored = readStoredBranch();
    if (stored) {
      if (stored.userKey && userKey && stored.userKey !== userKey) {
        writeStoredBranch(null);
      } else if (!session.locationId && stored.locationId && session.role !== "BUSINESS_ADMIN") {
        session.locationId = stored.locationId;
      }
    }

    syncRealSessionToTempBridge(session);
    return session;
  } catch {
    syncRealSessionToTempBridge(null);
    return null;
  }
}

export async function registerBusinessAccount(
  data: BusinessRegistrationData,
): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    try {
      await registerTempBusiness(data);
      return;
    } catch (err) {
      throw toAuthApiError(err);
    }
  }

  try {
    await apiClient.post("/auth/register-business", toRegisterBusinessPayload(data), {
      skipAuthRedirect: true,
      suppressErrorToast: true,
    });
  } catch (err) {
    throw toAuthApiError(err);
  }

  await fetchCurrentSession();
}

export async function logoutSession(): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    await logoutTempAuth();
    return;
  }

  try {
    await apiClient.post("/auth/logout", undefined, {
      skipAuthRedirect: true,
      suppressErrorToast: true,
    });
  } catch {
    // Allow client redirect even if network request fails
  } finally {
    writeStoredBranch(null);
    syncRealSessionToTempBridge(null);
  }
}

export async function switchActiveRole(
  targetRole: Role,
  branchId?: string | null,
): Promise<AuthSession | null> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    return switchTempActiveRole(targetRole, branchId);
  }

  try {
    const json = await apiClient.post<unknown>(
      "/auth/switch-role",
      { role: targetRole },
      { suppressErrorToast: true },
    );

    const session = parseSessionPayload(json);
    const userKey = extractSessionUserKey(json);

    if (session) {
      if (targetRole === "BUSINESS_ADMIN") {
        writeStoredBranch(null);
      } else if (branchId !== undefined) {
        writeStoredBranch(branchId ? { userKey, locationId: branchId } : null);
        if (branchId) {
          session.locationId = branchId;
        }
      } else {
        const stored = readStoredBranch();
        if (
          stored?.locationId &&
          (!stored.userKey || !userKey || stored.userKey === userKey) &&
          !session.locationId
        ) {
          session.locationId = stored.locationId;
        }
      }
    }

    syncRealSessionToTempBridge(session);
    return session;
  } catch (err) {
    throw toAuthApiError(err);
  }
}

export async function changeAccountPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    await changeTempOwnerPassword(input);
    return;
  }

  try {
    await apiClient.post("/auth/change-password", input, {
      suppressErrorToast: true,
    });
  } catch (err) {
    throw toAuthApiError(err);
  }
}

export async function changeTempPasswordAccount(input: {
  email: string;
  currentTempPassword: string;
  newPassword: string;
}): Promise<{ ok: true; role?: Role } | { ok: false; error: string }> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    return completeForcedPasswordChange({
      email: input.email,
      currentTempPassword: input.currentTempPassword,
    });
  }

  try {
    await apiClient.post(
      "/auth/change-temp-password",
      {
        email: input.email.trim().toLowerCase(),
        currentTempPassword: input.currentTempPassword,
        newPassword: input.newPassword,
      },
      {
        skipAuthRedirect: true,
        suppressErrorToast: true,
      },
    );

    await logoutSession();
    return { ok: true };
  } catch (err) {
    const authErr = toAuthApiError(err);
    return { ok: false, error: authErr.message };
  }
}

export async function requestOwnerPasswordReset(email: string): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    await new Promise((resolve) => setTimeout(resolve, 450));
    createOwnerResetRequest(email);
    return;
  }

  try {
    await apiClient.post(
      "/auth/password-reset-requests",
      { email: email.trim().toLowerCase() },
      {
        skipAuthRedirect: true,
        suppressErrorToast: true,
      },
    );
  } catch (err) {
    throw toAuthApiError(err);
  }
}
