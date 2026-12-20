import type {
  BusinessRegistrationData,
  TradeLicenseFileMeta,
} from "@/types/platform";

export type ApprovalQueueStatus =
  | "AWAITING_REVIEW"
  | "PENDING_MOTI"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";

export interface BusinessApplicationRecord {
  id: string;
  applicationCode: string;
  submittedAt: string;
  submittedLabel: string;
  status: ApprovalQueueStatus;
  flagged?: boolean;
  firstName: string;
  lastName: string;
  workEmail: string;
  countryCode: string;
  phoneNumber: string;
  corporateRole: string;
  nationalId: string;
  legalCompanyName: string;
  companyWebsite?: string;
  registeredAddress: string;
  city: string;
  postalCode: string;
  country: string;
  tradeLicenseNumber?: string;
  tradeLicenseExpiry?: string;
  tradeLicenseFile?: TradeLicenseFileMeta | null;
  digitalSignature: string;
}

export const STORAGE_KEY = "warka_business_applications_v1";

export const INITIAL_APPLICATIONS: BusinessApplicationRecord[] = [];

let cachedRaw: string | null = null;
let cachedList: BusinessApplicationRecord[] = INITIAL_APPLICATIONS;
const STORE_EVENT = "warka-business-applications-change";

export function subscribeApplications(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(STORE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(STORE_EVENT, handler);
  };
}

export function getServerApplicationsSnapshot(): BusinessApplicationRecord[] {
  return INITIAL_APPLICATIONS;
}

export function loadApplications(): BusinessApplicationRecord[] {
  if (typeof window === "undefined") return INITIAL_APPLICATIONS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      cachedRaw = null;
      cachedList = INITIAL_APPLICATIONS;
      return INITIAL_APPLICATIONS;
    }
    if (raw === cachedRaw) return cachedList;
    const parsed = JSON.parse(raw) as BusinessApplicationRecord[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      cachedRaw = raw;
      cachedList = parsed;
      return cachedList;
    }
    return INITIAL_APPLICATIONS;
  } catch {
    return INITIAL_APPLICATIONS;
  }
}

export function saveApplications(records: BusinessApplicationRecord[]) {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(records);
    cachedRaw = serialized;
    cachedList = records;
    localStorage.setItem(STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(STORE_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function addBusinessApplication(
  data: BusinessRegistrationData,
  applicationCode: string,
): BusinessApplicationRecord {
  const next: BusinessApplicationRecord = {
    id: `app-${Date.now()}`,
    applicationCode: applicationCode.startsWith("#")
      ? applicationCode
      : `#${applicationCode}`,
    submittedAt: new Date().toISOString(),
    submittedLabel: "Just now",
    status: "AWAITING_REVIEW",
    flagged: !data.tradeLicenseNumber && !data.tradeLicenseFile,
    firstName: data.firstName,
    lastName: data.lastName,
    workEmail: data.workEmail,
    countryCode: data.countryCode,
    phoneNumber: data.phoneNumber,
    corporateRole: data.corporateRole,
    nationalId: data.nationalId,
    legalCompanyName: data.legalCompanyName,
    companyWebsite: data.companyWebsite || undefined,
    registeredAddress: data.registeredAddress,
    city: data.city,
    postalCode: data.postalCode,
    country: data.country,
    tradeLicenseNumber: data.tradeLicenseNumber || undefined,
    tradeLicenseExpiry: data.tradeLicenseExpiry || undefined,
    tradeLicenseFile: data.tradeLicenseFile ?? null,
    digitalSignature: data.digitalSignature,
  };

  const current = loadApplications();
  saveApplications([next, ...current]);
  return next;
}

export function updateApplicationStatusInStore(
  id: string,
  status: "APPROVED" | "REJECTED" | "SUSPENDED",
): BusinessApplicationRecord[] {
  const current = loadApplications();
  const updated = current.map((item) =>
    item.id === id ? { ...item, status } : item,
  );
  saveApplications(updated);
  return updated;
}

export function isPendingStatus(status: ApprovalQueueStatus) {
  return (
    status === "AWAITING_REVIEW" ||
    status === "PENDING_MOTI" ||
    status === "IN_REVIEW"
  );
}
