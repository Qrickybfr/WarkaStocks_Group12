// TEMPORARY: replace with real API calls at backend integration

import { verifyStoredPassword } from "@/lib/temp-store/password";
import {
  createTempApiError,
  readTempDatabase,
  readTempSession,
  SUPER_ADMIN_CREDENTIALS,
  TEMP_SESSION_COOKIE,
  tempDelay,
  writeTempDatabase,
  writeTempSession,
  type TempSessionRecord,
} from "@/lib/temp-store/storage";
import {
  ROLE_LABEL,
  formatRolesLabel,
  getUserRoles,
  hasBothStaffRoles,
  resolveActiveRole,
} from "@/lib/permissions";
import type { BusinessApplicationRecord } from "@/lib/business-applications-store";
import type {
  AuthSession,
  BusinessRegistrationData,
  BusinessStatus,
  Role,
} from "@/types/platform";

function setTempSessionCookie(session: AuthSession | null) {
  if (typeof document === "undefined") return;
  if (!session) {
    document.cookie = `${TEMP_SESSION_COOKIE}=; path=/; max-age=0; samesite=lax`;
    return;
  }
  const encoded = encodeURIComponent(JSON.stringify(session));
  document.cookie = `${TEMP_SESSION_COOKIE}=${encoded}; path=/; max-age=86400; samesite=lax`;
}

function toAuthSession(
  record: TempSessionRecord | null,
): AuthSession | null {
  if (!record) return null;
  const db = readTempDatabase();
  const user = db.users.find((u) => u.id === record.userId) ?? null;
  const business = record.businessId
    ? db.businesses.find((b) => b.id === record.businessId) ?? null
    : null;

  const realRoles = user
    ? getUserRoles(user)
    : getUserRoles({ role: record.role, roles: record.roles });
  const realRole = realRoles[0] ?? record.role;
  const activeRole = resolveActiveRole(realRole, record.activeRole, realRoles);

  return {
    role: activeRole,
    realRole,
    realRoles,
    userName: user?.name,
    locationId: record.locationId ?? null,
    mustChangePassword: record.mustChangePassword,
    business: business
      ? {
          id: business.id,
          name: business.name,
          status: business.status,
        }
      : null,
  };
}

export function getActiveTempSession(): TempSessionRecord | null {
  return readTempSession();
}

export function getActiveBusinessId(): string | null {
  const session = readTempSession();
  return session?.businessId ?? null;
}

export function syncRealSessionToTempBridge(session: AuthSession | null): void {
  if (!session) {
    writeTempSession(null);
    return;
  }

  const businessId = session.business?.id ?? null;
  const realRoles =
    session.realRoles && session.realRoles.length > 0
      ? session.realRoles
      : [session.realRole ?? session.role];
  const realRole = session.realRole ?? realRoles[0] ?? session.role;

  writeTempSession({
    userId: "real-session-user",
    role: realRole,
    roles: realRoles,
    activeRole: session.role,
    businessId,
    businessStatus: session.business?.status,
    locationId: session.locationId ?? null,
    mustChangePassword: session.mustChangePassword,
  });

  if (businessId) {
    const db = readTempDatabase();
    let changed = false;

    if (!db.businesses.some((b) => b.id === businessId)) {
      db.businesses.push({
        id: businessId,
        name: session.business?.name || "Business",
        status: session.business?.status ?? "ACTIVE",
        createdAt: new Date().toISOString(),
      });
      changed = true;
    }

    if (
      session.locationId &&
      !db.locations.some(
        (l) => l.id === session.locationId && l.businessId === businessId,
      )
    ) {
      db.locations.push({
        id: session.locationId,
        businessId,
        name: "Assigned Branch",
        type: "SHOWROOM",
        isActive: true,
      });
      changed = true;
    }

    if (changed) {
      writeTempDatabase(db);
    }
  }
}

export async function loginTempAuth(input: {
  email: string;
  password: string;
  selectedRole?: Role | null;
}): Promise<AuthSession> {
  await tempDelay(300);
  const email = input.email.trim().toLowerCase();
  const db = readTempDatabase();

  // Check Super Admin
  if (email === SUPER_ADMIN_CREDENTIALS.email.toLowerCase()) {
    if (input.password !== SUPER_ADMIN_CREDENTIALS.password) {
      throw createTempApiError(
        "UNAUTHENTICATED",
        "Incorrect email or password.",
      );
    }
    if (input.selectedRole && input.selectedRole !== "SUPER_ADMIN") {
      throw createTempApiError(
        "FORBIDDEN",
        `Role mismatch: this account is registered as ${ROLE_LABEL.SUPER_ADMIN}, not ${ROLE_LABEL[input.selectedRole]}.`,
      );
    }

    const sessionRecord: TempSessionRecord = {
      userId: "user-super-admin",
      role: "SUPER_ADMIN",
      activeRole: "SUPER_ADMIN",
      businessId: null,
      locationId: null,
    };
    writeTempSession(sessionRecord);
    const authSession = toAuthSession(sessionRecord)!;
    setTempSessionCookie(authSession);
    return authSession;
  }

  const user = db.users.find(
    (u) => u.email.trim().toLowerCase() === email,
  );
  if (!user) {
    throw createTempApiError(
      "UNAUTHENTICATED",
      "Incorrect email or password.",
    );
  }
  if (!user.isActive) {
    throw createTempApiError(
      "FORBIDDEN",
      "This account has been deactivated. Contact your business owner.",
    );
  }
  const passwordValid = await verifyStoredPassword(
    input.password,
    user.passwordHash,
    user.password,
  );
  if (!passwordValid) {
    throw createTempApiError(
      "UNAUTHENTICATED",
      "Incorrect email or password.",
    );
  }

  const business = user.businessId
    ? db.businesses.find((b) => b.id === user.businessId) ?? null
    : null;

  if (!business) {
    throw createTempApiError("UNAUTHENTICATED");
  }

  if (business.status === "SUSPENDED") {
    throw createTempApiError("BUSINESS_NOT_ACTIVE");
  }

  const userRoles = getUserRoles(user);
  if (input.selectedRole && !userRoles.includes(input.selectedRole)) {
    if (user.role === "BUSINESS_ADMIN") {
      throw createTempApiError(
        "FORBIDDEN",
        "This is a business owner account. Sign in with the Business Owner card, then use Work as to open the Storekeeper or Sales pages.",
      );
    }
    throw createTempApiError(
      "FORBIDDEN",
      `Role mismatch: this account is registered as ${formatRolesLabel(userRoles)}, not ${ROLE_LABEL[input.selectedRole]}.`,
    );
  }
  const activeRole: Role = input.selectedRole ?? userRoles[0];

  const activeLocations = db.locations
    .filter((l) => l.businessId === business.id && l.isActive !== false)
    .sort((a, b) => a.name.localeCompare(b.name));

  const resolvedLocationId =
    user.role === "STOREKEEPER" || user.role === "SALES_REP"
      ? user.locationId && activeLocations.some((l) => l.id === user.locationId)
        ? user.locationId
        : (activeLocations[0]?.id ?? null)
      : activeRole !== "BUSINESS_ADMIN"
        ? (activeLocations[0]?.id ?? null)
        : null;

  const sessionRecord: TempSessionRecord = {
    userId: user.id,
    role: userRoles[0],
    roles: userRoles,
    activeRole,
    businessId: business.id,
    locationId: resolvedLocationId,
  };
  writeTempSession(sessionRecord);
  const authSession = toAuthSession(sessionRecord)!;
  setTempSessionCookie(authSession);
  return authSession;
}

export async function registerTempBusiness(
  data: BusinessRegistrationData,
): Promise<void> {
  await tempDelay(300);
  const db = readTempDatabase();
  const email = data.workEmail.trim().toLowerCase();

  const duplicate = db.users.some(
    (u) => u.email.trim().toLowerCase() === email,
  );
  if (duplicate) {
    throw createTempApiError("DUPLICATE_EMAIL");
  }

  const businessId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const appCode = `#APP-${new Date().getFullYear()}-${String(db.applications.length + 1).padStart(4, "0")}`;

  const business = {
    id: businessId,
    name: data.legalCompanyName.trim(),
    status: "PENDING" as BusinessStatus,
    phone: `${data.countryCode} ${data.phoneNumber}`.trim(),
    address: `${data.registeredAddress}, ${data.city}, ${data.country}`.trim(),
    createdAt: nowIso,
  };

  const defaultLocation = {
    id: crypto.randomUUID(),
    businessId,
    name: "Main",
    type: "SHOWROOM" as const,
    isActive: true,
  };

  const ownerUser = {
    id: crypto.randomUUID(),
    businessId,
    locationId: null,
    name: `${data.firstName} ${data.lastName}`.trim(),
    email,
    password: data.password,
    role: "BUSINESS_ADMIN" as const,
    isActive: true,
    createdAt: nowIso,
  };

  const appRecord: BusinessApplicationRecord = {
    id: businessId,
    applicationCode: appCode,
    submittedAt: nowIso,
    submittedLabel: new Date(nowIso).toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    }),
    status: "AWAITING_REVIEW",
    firstName: data.firstName.trim(),
    lastName: data.lastName.trim(),
    workEmail: email,
    countryCode: data.countryCode,
    phoneNumber: data.phoneNumber,
    corporateRole: data.corporateRole,
    nationalId: data.nationalId,
    legalCompanyName: data.legalCompanyName.trim(),
    companyWebsite: data.companyWebsite,
    registeredAddress: data.registeredAddress,
    city: data.city,
    country: data.country,
    tradeLicenseNumber: data.tradeLicenseNumber,
    tradeLicenseExpiry: data.tradeLicenseExpiry,
    tradeLicenseFile: data.tradeLicenseFile ?? null,
    digitalSignature: data.digitalSignature,
  };

  writeTempDatabase({
    ...db,
    businesses: [business, ...db.businesses],
    locations: [...db.locations, defaultLocation],
    users: [...db.users, ownerUser],
    applications: [appRecord, ...db.applications],
  });

  const sessionRecord: TempSessionRecord = {
    userId: ownerUser.id,
    role: "BUSINESS_ADMIN",
    activeRole: "BUSINESS_ADMIN",
    businessId,
    locationId: null,
  };
  writeTempSession(sessionRecord);
  setTempSessionCookie({
    role: "BUSINESS_ADMIN",
    userName: ownerUser.name,
    locationId: null,
    business: {
      id: businessId,
      name: business.name,
      status: "PENDING",
    },
  });
}

export async function logoutTempAuth(): Promise<void> {
  await tempDelay(150);
  writeTempSession(null);
  setTempSessionCookie(null);
}

export function refreshTempSessionCookie(): void {
  const session = readTempSession();
  if (!session) return;
  setTempSessionCookie(toAuthSession(session));
}

export function setTempCurrentBranch(
  locationId: string | null,
): AuthSession | null {
  const session = readTempSession();
  if (!session || !session.businessId) return null;

  const db = readTempDatabase();
  const activeLocations = db.locations
    .filter((l) => l.businessId === session.businessId && l.isActive !== false)
    .sort((a, b) => a.name.localeCompare(b.name));

  // Staff accounts cannot switch away from their assigned branch
  if (session.role !== "BUSINESS_ADMIN") {
    const user = db.users.find((u) => u.id === session.userId);
    const allowedId =
      user?.locationId && activeLocations.some((l) => l.id === user.locationId)
        ? user.locationId
        : (activeLocations[0]?.id ?? null);
    const nextSession: TempSessionRecord = {
      ...session,
      locationId: allowedId,
    };
    writeTempSession(nextSession);
    const auth = toAuthSession(nextSession);
    setTempSessionCookie(auth);
    return auth;
  }

  const valid =
    locationId && activeLocations.some((l) => l.id === locationId)
      ? locationId
      : session.activeRole !== "BUSINESS_ADMIN"
        ? (activeLocations[0]?.id ?? null)
        : null;

  const nextSession: TempSessionRecord = {
    ...session,
    locationId: valid,
  };
  writeTempSession(nextSession);
  const auth = toAuthSession(nextSession);
  setTempSessionCookie(auth);
  return auth;
}

export function switchTempActiveRole(
  targetRole: Role,
  branchId?: string | null,
): AuthSession | null {
  const session = readTempSession();
  if (!session || !session.businessId) return null;

  const db = readTempDatabase();
  const user = db.users.find((u) => u.id === session.userId) ?? null;
  const userRoles = user
    ? getUserRoles(user)
    : getUserRoles({ role: session.role, roles: session.roles });
  const realRole = userRoles[0] ?? session.role;

  if (realRole !== "BUSINESS_ADMIN" && !hasBothStaffRoles(realRole, userRoles)) {
    return toAuthSession(session);
  }

  const nextActiveRole = resolveActiveRole(realRole, targetRole, userRoles);
  const activeLocations = db.locations
    .filter((l) => l.businessId === session.businessId && l.isActive !== false)
    .sort((a, b) => a.name.localeCompare(b.name));

  let nextLocationId: string | null = session.locationId ?? null;
  if (realRole === "BUSINESS_ADMIN") {
    if (nextActiveRole !== "BUSINESS_ADMIN") {
      if (branchId && activeLocations.some((l) => l.id === branchId)) {
        nextLocationId = branchId;
      } else if (
        session.locationId &&
        activeLocations.some((l) => l.id === session.locationId)
      ) {
        nextLocationId = session.locationId;
      } else {
        nextLocationId = activeLocations[0]?.id ?? null;
      }
    } else {
      nextLocationId = null;
    }
  }

  const nextSession: TempSessionRecord = {
    ...session,
    role: realRole,
    roles: userRoles,
    activeRole: nextActiveRole,
    locationId: nextLocationId,
  };
  writeTempSession(nextSession);
  const auth = toAuthSession(nextSession);
  setTempSessionCookie(auth);
  return auth;
}

export function fetchTempSession(): AuthSession | null {
  const fromMemory = toAuthSession(readTempSession());
  if (fromMemory) return fromMemory;

  if (typeof document === "undefined") return null;
  const prefix = `${TEMP_SESSION_COOKIE}=`;
  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(prefix));
  if (!match) return null;
  try {
    return JSON.parse(decodeURIComponent(match.slice(prefix.length))) as AuthSession;
  } catch {
    return null;
  }
}

