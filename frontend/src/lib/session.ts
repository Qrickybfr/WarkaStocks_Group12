import { cookies } from "next/headers";
import { cache } from "react";
import { parseSessionPayload } from "@/lib/api/mappers/auth";
import type { AuthSession, BusinessStatus, Role } from "@/types/platform";

export interface SessionLookupResult {
  session: AuthSession | null;
  businessSuspended: boolean;
}

export const getSessionOrStatus = cache(
  async (): Promise<SessionLookupResult> => {
    const cookieStore = await cookies();
    const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
    const backendUrl = process.env.BACKEND_URL?.trim().replace(/\/$/, "");

    if (!apiUrl && !backendUrl) {
      const raw = cookieStore.get("warka_session")?.value;
      if (!raw) return { session: null, businessSuspended: false };
      try {
        return {
          session: parseSessionPayload(JSON.parse(decodeURIComponent(raw))),
          businessSuspended: false,
        };
      } catch {
        return { session: null, businessSuspended: false };
      }
    }

    const cookieHeader = cookieStore.toString();
    if (!cookieHeader) return { session: null, businessSuspended: false };

    const serverApiBase = backendUrl
      ? `${backendUrl}/api/v1`
      : apiUrl && /^https?:\/\//i.test(apiUrl)
        ? apiUrl.replace(/\/$/, "")
        : null;

    if (!serverApiBase) return { session: null, businessSuspended: false };

    try {
      const headers: Record<string, string> = {
        cookie: cookieHeader,
        accept: "application/json",
      };
      const proxySecret = process.env.PROXY_SECRET?.trim();
      if (proxySecret) {
        headers["x-warka-proxy-secret"] = proxySecret;
      }

      const response = await fetch(`${serverApiBase}/auth/me`, {
        method: "GET",
        headers,
        cache: "no-store",
      });

      if (response.status === 403) {
        try {
          const errJson = (await response.json()) as {
            code?: string;
            error?: { code?: string };
          };
          const code = errJson.error?.code ?? errJson.code;
          if (code === "BUSINESS_NOT_ACTIVE") {
            return { session: null, businessSuspended: true };
          }
        } catch {
          // fall through
        }
        return { session: null, businessSuspended: false };
      }

      if (!response.ok) return { session: null, businessSuspended: false };
      const json: unknown = await response.json();
      return {
        session: parseSessionPayload(json),
        businessSuspended: false,
      };
    } catch {
      return { session: null, businessSuspended: false };
    }
  },
);

export const getSession = cache(async (): Promise<AuthSession | null> => {
  const { session } = await getSessionOrStatus();
  return session;
});

export async function getRole(): Promise<Role | null> {
  const session = await getSession();
  return session?.role ?? null;
}

export async function getBusinessStatus(): Promise<BusinessStatus | null> {
  const session = await getSession();
  return session?.business?.status ?? null;
}

export async function getBusinessName(): Promise<string | null> {
  const session = await getSession();
  return session?.business?.name ?? null;
}

export async function getMustChangePassword(): Promise<boolean> {
  const session = await getSession();
  return session?.mustChangePassword ?? false;
}
