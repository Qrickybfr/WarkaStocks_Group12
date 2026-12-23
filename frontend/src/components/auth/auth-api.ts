import { getErrorMessage } from "@/lib/errors";
import { isBusinessStatus, isRole } from "@/lib/permissions";
import {
  fetchTempSession,
  loginTempAuth,
  logoutTempAuth,
  registerTempBusiness,
  switchTempActiveRole,
  syncRealSessionToTempBridge,
} from "@/lib/temp-store/session-store";
import type {
  AuthSession,
  BusinessRegistrationData,
  BusinessStatus,
  Role,
} from "@/types/platform";

export class AuthApiError extends Error {
  code: string | null;

  constructor(message: string, code: string | null = null) {
    super(message);
    this.name = "AuthApiError";
    this.code = code;
  }
}

function getApiBaseUrl(): string | null {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  return apiUrl ? apiUrl.replace(/\/$/, "") : null;
}

function toAuthApiError(payload: unknown): AuthApiError {
  const record =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : null;
  const nested =
    record?.error && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : record;
  const code = nested && typeof nested.code === "string" ? nested.code : null;
  const message =
    nested && typeof nested.message === "string" && nested.message
      ? nested.message
      : getErrorMessage(payload);
  return new AuthApiError(message, code);
}

function normalizeStatus(value: unknown): BusinessStatus | null {
  if (typeof value !== "string") return null;
  const upper = value.toUpperCase();
  if (upper === "APPROVED") return "ACTIVE";
  return isBusinessStatus(upper) ? upper : null;
}

function parseSessionPayload(raw: unknown): AuthSession | null {
  if (!raw || typeof raw !== "object") return null;
  const root = raw as Record<string, unknown>;
  const data =
    root.data && typeof root.data === "object"
      ? (root.data as Record<string, unknown>)
      : root;

  const user =
    data.user && typeof data.user === "object"
      ? (data.user as Record<string, unknown>)
      : data;

  const rawRole = user.role ?? data.role;
  if (typeof rawRole !== "string" || !isRole(rawRole)) {
    return null;
  }

  const rawBusiness =
    data.business && typeof data.business === "object"
      ? (data.business as Record<string, unknown>)
      : null;

  let business: AuthSession["business"] = null;
  if (rawBusiness) {
    const status = normalizeStatus(rawBusiness.status);
    if (status) {
      business = {
        id: typeof rawBusiness.id === "string" ? rawBusiness.id : undefined,
        name:
          typeof rawBusiness.name === "string"
            ? rawBusiness.name
            : typeof rawBusiness.legalCompanyName === "string"
              ? rawBusiness.legalCompanyName
              : "",
        status,
      };
    }
  }

  return {
    role: rawRole,
    mustChangePassword: Boolean(
      user.mustChangePassword ?? data.mustChangePassword,
    ),
    business,
  };
}

async function throwParsedApiError(response: Response): Promise<never> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // non-JSON response
  }
  throw toAuthApiError(payload);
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

  const response = await fetch(`${baseUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      rememberDevice: input.rememberDevice,
    }),
  });

  if (!response.ok) {
    await throwParsedApiError(response);
  }

  await fetchCurrentSession();
}

export async function fetchCurrentSession(): Promise<AuthSession | null> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    return fetchTempSession();
  }

  const response = await fetch(`${baseUrl}/auth/me`, {
    method: "GET",
    headers: { accept: "application/json" },
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    syncRealSessionToTempBridge(null);
    return null;
  }

  const json: unknown = await response.json();
  const session = parseSessionPayload(json);
  syncRealSessionToTempBridge(session);
  return session;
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

  const response = await fetch(`${baseUrl}/auth/register-business`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });

  if (!response.ok) {
    await throwParsedApiError(response);
  }
}

export async function logoutSession(): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    await logoutTempAuth();
    return;
  }

  try {
    await fetch(`${baseUrl}/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Allow client redirect even if network request fails
  } finally {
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

  const response = await fetch(`${baseUrl}/auth/switch-role`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ role: targetRole, locationId: branchId ?? null }),
  });

  if (!response.ok) {
    await throwParsedApiError(response);
  }

  const json: unknown = await response.json();
  const session = parseSessionPayload(json);
  syncRealSessionToTempBridge(session);
  return session;
}
