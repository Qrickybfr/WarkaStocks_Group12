import { cookies } from "next/headers";
import { isBusinessStatus, isRole } from "@/lib/permissions";
import type { AuthSession, BusinessStatus, Role } from "@/types/platform";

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

  const rawUserName =
    typeof user.name === "string"
      ? user.name
      : typeof user.fullName === "string"
        ? user.fullName
        : typeof data.userName === "string"
          ? data.userName
          : typeof data.name === "string"
            ? data.name
            : undefined;

  const rawLocationId =
    typeof user.locationId === "string"
      ? user.locationId
      : typeof data.locationId === "string"
        ? data.locationId
        : null;

  return {
    role: rawRole,
    userName: rawUserName?.trim() || undefined,
    locationId: rawLocationId,
    mustChangePassword: Boolean(
      user.mustChangePassword ?? data.mustChangePassword,
    ),
    business,
  };
}

export async function getSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();

  if (!apiUrl) {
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

  try {
    const response = await fetch(`${apiUrl.replace(/\/$/, "")}/auth/me`, {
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
}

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
