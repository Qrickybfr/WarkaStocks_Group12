import { cookies } from "next/headers";
import { cache } from "react";
import { parseSessionPayload } from "@/lib/api/mappers/auth";
import type { AuthSession, BusinessStatus, Role } from "@/types/platform";

export const getSession = cache(async (): Promise<AuthSession | null> => {
  const cookieStore = await cookies();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  const backendUrl = process.env.BACKEND_URL?.trim().replace(/\/$/, "");

  if (!apiUrl && !backendUrl) {
    const raw = cookieStore.get("warka_session")?.value;
    if (!raw) return null;
    try {
      return parseSessionPayload(JSON.parse(decodeURIComponent(raw)));
    } catch {
      return null;
    }
  }

  const cookieHeader = cookieStore.toString();
  if (!cookieHeader) return null;

  const serverApiBase = backendUrl
    ? `${backendUrl}/api/v1`
    : apiUrl && /^https?:\/\//i.test(apiUrl)
      ? apiUrl.replace(/\/$/, "")
      : null;

  if (!serverApiBase) return null;

  try {
    const response = await fetch(`${serverApiBase}/auth/me`, {
      method: "GET",
      headers: {
        cookie: cookieHeader,
        accept: "application/json",
      },
      cache: "no-store",
    });

    if (!response.ok) return null;
    const json: unknown = await response.json();
    return parseSessionPayload(json);
  } catch {
    return null;
  }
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
