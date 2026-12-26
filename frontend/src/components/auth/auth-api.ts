import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import {
  extractSessionUserKey,
  parseSessionPayload,
  toRegisterBusinessPayload,
} from "@/lib/api/mappers/auth";
import { getErrorMessage } from "@/lib/errors";
import {
  readStoredBranch,
  setPendingTempEmail,
  writeStoredBranch,
} from "@/lib/session-storage";
import type {
  AuthSession,
  BusinessRegistrationData,
  Role,
} from "@/types/platform";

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
  try {
    const json = await apiClient.get<unknown>("/auth/me", {
      skipAuthRedirect: true,
      suppressErrorToast: true,
      cache: "no-store",
    });

    const session = parseSessionPayload(json);
    if (!session) {
      writeStoredBranch(null);
      return null;
    }

    const userKey = extractSessionUserKey(json);
    const stored = readStoredBranch();
    if (stored) {
      if (stored.userKey && userKey && stored.userKey !== userKey) {
        writeStoredBranch(null);
      } else if (
        !session.locationId &&
        stored.locationId &&
        session.role !== "BUSINESS_ADMIN"
      ) {
        session.locationId = stored.locationId;
      }
    }

    return session;
  } catch {
    return null;
  }
}

export async function registerBusinessAccount(
  data: BusinessRegistrationData,
): Promise<void> {
  try {
    await apiClient.post(
      "/auth/register-business",
      toRegisterBusinessPayload(data),
      {
        skipAuthRedirect: true,
        suppressErrorToast: true,
      },
    );
  } catch (err) {
    throw toAuthApiError(err);
  }

  await fetchCurrentSession();
}

export async function logoutSession(): Promise<void> {
  try {
    await apiClient.post("/auth/logout", undefined, {
      skipAuthRedirect: true,
      suppressErrorToast: true,
    });
  } catch {
    // Allow client redirect even if network request fails
  } finally {
    writeStoredBranch(null);
  }
}

export async function switchActiveRole(
  targetRole: Role,
  branchId?: string | null,
): Promise<AuthSession | null> {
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

    return session;
  } catch (err) {
    throw toAuthApiError(err);
  }
}

export async function changeAccountPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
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

    setPendingTempEmail(null);
    await logoutSession();
    return { ok: true };
  } catch (err) {
    const authErr = toAuthApiError(err);
    return { ok: false, error: authErr.message };
  }
}

export async function requestOwnerPasswordReset(email: string): Promise<void> {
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
