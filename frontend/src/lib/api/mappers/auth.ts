import {
  getUserRoles,
  isBusinessStatus,
  isRole,
  resolveActiveRole,
} from "@/lib/permissions";
import type {
  AuthSession,
  BusinessRegistrationData,
  BusinessStatus,
  Role,
} from "@/types/platform";

function normalizeStatus(value: unknown): BusinessStatus | null {
  if (typeof value !== "string") return null;
  const upper = value.toUpperCase();
  if (upper === "APPROVED") return "ACTIVE";
  return isBusinessStatus(upper) ? upper : null;
}

export function extractSessionUserKey(raw: unknown): string | null {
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

  if (typeof user.id === "string" && user.id.trim()) return user.id.trim();
  if (typeof user.email === "string" && user.email.trim()) {
    return user.email.trim().toLowerCase();
  }
  return null;
}

export function parseSessionPayload(raw: unknown): AuthSession | null {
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
  const rawRealRole = user.realRole ?? data.realRole ?? rawRole;
  if (typeof rawRealRole !== "string" || !isRole(rawRealRole)) {
    return null;
  }
  const rawRoles = user.roles ?? data.realRoles ?? data.roles;
  const realRoles = getUserRoles({ role: rawRealRole, roles: rawRoles });
  const realRole: Role = realRoles[0] ?? rawRealRole;
  const rawActiveRole = user.activeRole ?? data.activeRole ?? rawRole;
  const effectiveRole = resolveActiveRole(realRole, rawActiveRole, realRoles);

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
    role: effectiveRole,
    realRole,
    realRoles,
    userName: rawUserName?.trim() || undefined,
    locationId: rawLocationId,
    mustChangePassword: Boolean(
      user.mustChangePassword ?? data.mustChangePassword,
    ),
    business,
  };
}

export function toRegisterBusinessPayload(data: BusinessRegistrationData) {
  const companyWebsite = data.companyWebsite?.trim();
  const tradeLicenseNumber = data.tradeLicenseNumber?.trim();
  const tradeLicenseExpiry = data.tradeLicenseExpiry?.trim();

  return {
    firstName: data.firstName.trim(),
    lastName: data.lastName.trim(),
    workEmail: data.workEmail.trim(),
    countryCode: data.countryCode.trim(),
    phoneNumber: data.phoneNumber.trim(),
    password: data.password,
    corporateRole: data.corporateRole.trim(),
    nationalId: data.nationalId.trim(),
    legalCompanyName: data.legalCompanyName.trim(),
    ...(companyWebsite ? { companyWebsite } : {}),
    registeredAddress: data.registeredAddress.trim(),
    city: data.city.trim(),
    country: data.country.trim(),
    ...(tradeLicenseNumber ? { tradeLicenseNumber } : {}),
    ...(tradeLicenseExpiry ? { tradeLicenseExpiry } : {}),
    tradeLicenseFile: data.tradeLicenseFile
      ? {
          name: data.tradeLicenseFile.name.trim(),
          size: data.tradeLicenseFile.size,
          type: data.tradeLicenseFile.type.trim(),
        }
      : null,
    certifyAccuracy: true as const,
    agreePolicies: true as const,
    digitalSignature: data.digitalSignature.trim(),
  };
}
