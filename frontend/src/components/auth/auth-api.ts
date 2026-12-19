import { getErrorMessage } from "@/lib/errors";
import { isBusinessStatus, isRole } from "@/lib/permissions";
import type {
  AuthSession,
  BusinessRegistrationData,
  BusinessStatus,
  Role,
} from "@/types/platform";

const FRONTEND_SESSION_COOKIE = "warka_session";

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

function setFrontendSessionCookie(session: AuthSession): void {
  if (typeof document === "undefined") return;
  const encoded = encodeURIComponent(JSON.stringify(session));
  document.cookie = `${FRONTEND_SESSION_COOKIE}=${encoded}; path=/; max-age=86400; samesite=lax`;
}

function clearFrontendSessionCookie(): void {
  if (typeof document === "undefined") return;
  document.cookie = `${FRONTEND_SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

function readFrontendSessionCookie(): AuthSession | null {
  if (typeof document === "undefined") return null;
  const prefix = `${FRONTEND_SESSION_COOKIE}=`;
  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(prefix));
  if (!match) return null;
  try {
    const raw = decodeURIComponent(match.slice(prefix.length));
    return parseSessionPayload(JSON.parse(raw));
  } catch {
    return null;
  }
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

  const record =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : null;
  const nested =
    record?.error && typeof record.error === "object"
      ? (record.error as Record<string, unknown>)
      : record;
  const code = nested && typeof nested.code === "string" ? nested.code : null;

  throw new AuthApiError(getErrorMessage(payload), code);
}

export async function loginWithCredentials(input: {
  email: string;
  password: string;
  rememberDevice?: boolean;
  role?: Role | null;
}): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    const existing = readFrontendSessionCookie();
    const role: Role = input.role ?? "BUSINESS_ADMIN";
    const isPendingOwner =
      role === "BUSINESS_ADMIN" && existing?.business?.status === "PENDING";

    setFrontendSessionCookie({
      role,
      business:
        role === "SUPER_ADMIN"
          ? null
          : {
              name: existing?.business?.name || "Warka Business",
              status: isPendingOwner ? "PENDING" : "ACTIVE",
            },
    });
    return;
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
}

export async function fetchCurrentSession(): Promise<AuthSession | null> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    return readFrontendSessionCookie();
  }

  const response = await fetch(`${baseUrl}/auth/me`, {
    method: "GET",
    headers: { accept: "application/json" },
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  const json: unknown = await response.json();
  return parseSessionPayload(json);
}

export async function registerBusinessAccount(
  data: BusinessRegistrationData,
): Promise<void> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    setFrontendSessionCookie({
      role: "BUSINESS_ADMIN",
      business: {
        name: data.legalCompanyName.trim() || "My Business",
        status: "PENDING",
      },
    });
    return;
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
    clearFrontendSessionCookie();
    return;
  }

  try {
    await fetch(`${baseUrl}/auth/logout`, {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Allow client redirect even if network request fails
  }
}
