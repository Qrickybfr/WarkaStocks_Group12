import { isPublicPath } from "@/lib/permissions";
import { ApiError, parseApiErrorResponse } from "./errors";
import { beginSlowRequest, pushApiErrorToast } from "./notifications";

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  skipAuthRedirect?: boolean;
  suppressErrorToast?: boolean;
  onUnauthorized?: () => void;
}

let unauthorizedHandler: (() => void) | null = null;

export function registerUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function idempotencyKey(): string {
  return crypto.randomUUID();
}

export function getApiBaseUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL?.trim() || "/api/v1";
  return raw.replace(/\/$/, "");
}

function buildApiUrl(path: string): string {
  const baseUrl = getApiBaseUrl();
  let normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (baseUrl.endsWith("/api/v1") && normalizedPath.startsWith("/api/v1/")) {
    normalizedPath = normalizedPath.slice("/api/v1".length);
  } else if (baseUrl.endsWith("/api/v1") && normalizedPath === "/api/v1") {
    normalizedPath = "";
  }
  return `${baseUrl}${normalizedPath}`;
}

function shouldSkip401Redirect(
  path: string,
  skipAuthRedirect?: boolean,
): boolean {
  if (skipAuthRedirect) return true;
  const cleanPath = path.replace(/^\/api\/v1/, "");
  if (
    cleanPath.startsWith("/auth/login") ||
    cleanPath.startsWith("/auth/me") ||
    cleanPath.startsWith("/public/")
  ) {
    return true;
  }
  if (typeof window !== "undefined" && isPublicPath(window.location.pathname)) {
    return true;
  }
  return false;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    body,
    headers: customHeaders,
    skipAuthRedirect,
    suppressErrorToast,
    onUnauthorized,
    ...rest
  } = options;

  const headers = new Headers(customHeaders);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  let serializedBody: BodyInit | undefined;
  if (body !== undefined) {
    if (body instanceof FormData || body instanceof Blob || typeof body === "string") {
      serializedBody = body;
    } else {
      if (!headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }
      serializedBody = JSON.stringify(body);
    }
  }

  const slowTracker: { stop: (() => void) | null } = { stop: null };
  const slowTimer =
    typeof window !== "undefined"
      ? window.setTimeout(() => {
          slowTracker.stop = beginSlowRequest();
        }, 3000)
      : null;

  try {
    const response = await fetch(buildApiUrl(path), {
      ...rest,
      headers,
      credentials: "include",
      body: serializedBody,
    });

    if (!response.ok) {
      const apiError = await parseApiErrorResponse(response);

      if (
        apiError.status === 401 &&
        !shouldSkip401Redirect(path, skipAuthRedirect)
      ) {
        onUnauthorized?.();
        unauthorizedHandler?.();
        if (
          typeof window !== "undefined" &&
          window.location.pathname !== "/login"
        ) {
          window.location.assign("/login");
        }
      } else if (
        apiError.status === 403 &&
        apiError.code === "PASSWORD_CHANGE_REQUIRED"
      ) {
        if (
          typeof window !== "undefined" &&
          window.location.pathname !== "/change-password"
        ) {
          window.location.assign("/change-password");
        }
      } else if (
        apiError.status === 403 &&
        apiError.code === "BUSINESS_NOT_ACTIVE" &&
        !shouldSkip401Redirect(path, skipAuthRedirect)
      ) {
        if (
          typeof window !== "undefined" &&
          window.location.pathname !== "/pending-approval"
        ) {
          window.location.assign("/pending-approval?status=suspended");
        }
      }

      if (!suppressErrorToast) {
        pushApiErrorToast(apiError.message, apiError.requestId);
      }

      throw apiError;
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const text = await response.text();
    if (!text) {
      return undefined as T;
    }

    return JSON.parse(text) as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    const networkError = new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Unable to reach the server. Please check your connection.",
    });
    if (!suppressErrorToast) {
      pushApiErrorToast(networkError.message);
    }
    throw networkError;
  } finally {
    if (slowTimer !== null && typeof window !== "undefined") {
      window.clearTimeout(slowTimer);
    }
    slowTracker.stop?.();
  }
}

export const apiClient = {
  get: <T>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "PATCH", body }),
  put: <T>(path: string, body?: unknown, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "PUT", body }),
  delete: <T>(path: string, options?: ApiRequestOptions) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};
