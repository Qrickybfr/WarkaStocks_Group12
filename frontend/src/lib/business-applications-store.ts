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

export const INITIAL_APPLICATIONS: BusinessApplicationRecord[] = [
  {
    id: "app-1",
    applicationCode: "#APP-2026-8812",
    submittedAt: "2026-12-14T10:30:00Z",
    submittedLabel: "Dec 14, 2026",
    status: "AWAITING_REVIEW",
    firstName: "Tewodros",
    lastName: "Kassahun",
    workEmail: "t.kassahun@entotoagro.et",
    countryCode: "+251",
    phoneNumber: "91 123 4567",
    corporateRole: "Managing Director / Founder",
    nationalId: "ID-88402-194A",
    legalCompanyName: "Entoto Agro Logistics PLC",
    companyWebsite: "https://entotoagro.et",
    registeredAddress: "Akaki-Kaliti Sub-City, Woreda 01, House No. 895/B",
    city: "Addis Ababa",
    postalCode: "1000",
    country: "Ethiopia",
    tradeLicenseNumber: "ET/AA/014/2021/004128",
    tradeLicenseExpiry: "2027-06-30",
    tradeLicenseFile: {
      name: "Ministry_of_Trade_License_2026.pdf",
      size: 2_457_600,
      type: "application/pdf",
    },
    digitalSignature: "Tewodros Kassahun",
  },
  {
    id: "biz-addis-trading",
    applicationCode: "#APP-2026-7942",
    submittedAt: "2026-11-19T13:45:00Z",
    submittedLabel: "Nov 19, 2026",
    status: "APPROVED",
    firstName: "Dawit",
    lastName: "Bekele",
    workEmail: "dawit@addistrading.et",
    countryCode: "+251",
    phoneNumber: "91 122 3344",
    corporateRole: "Managing Director / Founder",
    nationalId: "ID-74210-108G",
    legalCompanyName: "Addis Trading & Distribution PLC",
    companyWebsite: "https://addistrading.et",
    registeredAddress: "Bole Sub-City, Woreda 03",
    city: "Addis Ababa",
    postalCode: "1000",
    country: "Ethiopia",
    tradeLicenseNumber: "ET/AA/002/2019/004892",
    tradeLicenseExpiry: "2027-12-31",
    tradeLicenseFile: {
      name: "Addis_Trading_License.pdf",
      size: 2_120_000,
      type: "application/pdf",
    },
    digitalSignature: "Dawit Bekele",
  },
  {
    id: "biz-ethio-industrial",
    applicationCode: "#APP-2026-8104",
    submittedAt: "2026-11-28T09:00:00Z",
    submittedLabel: "Nov 28, 2026",
    status: "APPROVED",
    firstName: "Yohannes",
    lastName: "Alemu",
    workEmail: "y.alemu@ethioindustrial.com",
    countryCode: "+251",
    phoneNumber: "91 312 4400",
    corporateRole: "Managing Director / Founder",
    nationalId: "ID-91024-712F",
    legalCompanyName: "Ethio Industrial Supplies Ltd",
    companyWebsite: "https://ethioindustrial.com",
    registeredAddress: "Bole Industrial Park, Plot 04",
    city: "Addis Ababa",
    postalCode: "1000",
    country: "Ethiopia",
    tradeLicenseNumber: "ET/AA/007/2020/003190",
    tradeLicenseExpiry: "2028-01-15",
    tradeLicenseFile: {
      name: "Ethio_Industrial_License.pdf",
      size: 1_950_000,
      type: "application/pdf",
    },
    digitalSignature: "Yohannes Alemu",
  },
  {
    id: "biz-gonder-market",
    applicationCode: "#APP-2026-7721",
    submittedAt: "2026-11-05T11:10:00Z",
    submittedLabel: "Nov 05, 2026",
    status: "SUSPENDED",
    firstName: "Mulugeta",
    lastName: "Tadesse",
    workEmail: "mulugeta@gondermarket.et",
    countryCode: "+251",
    phoneNumber: "91 504 8811",
    corporateRole: "General Manager",
    nationalId: "ID-61904-332H",
    legalCompanyName: "Gonder Market Traders Assoc.",
    companyWebsite: "",
    registeredAddress: "Piassa Commercial Block 7",
    city: "Gondar",
    postalCode: "6000",
    country: "Ethiopia",
    tradeLicenseNumber: "ET/AM/011/2021/007721",
    tradeLicenseExpiry: "2026-10-30",
    tradeLicenseFile: null,
    digitalSignature: "Mulugeta Tadesse",
  },
  {
    id: "biz-sheger-pharma",
    applicationCode: "#APP-2026-8420",
    submittedAt: "2026-12-02T15:20:00Z",
    submittedLabel: "Dec 02, 2026",
    status: "APPROVED",
    firstName: "Hanna",
    lastName: "Girma",
    workEmail: "hgirma@shegerpharma.et",
    countryCode: "+251",
    phoneNumber: "91 408 2219",
    corporateRole: "Chief Operating Officer",
    nationalId: "ID-84201-519J",
    legalCompanyName: "Sheger Pharmaceuticals S.C.",
    companyWebsite: "https://shegerpharma.et",
    registeredAddress: "Kirkos Sub-City, Woreda 05",
    city: "Addis Ababa",
    postalCode: "1000",
    country: "Ethiopia",
    tradeLicenseNumber: "ET/AA/015/2022/006420",
    tradeLicenseExpiry: "2027-08-19",
    tradeLicenseFile: null,
    digitalSignature: "Hanna Girma",
  },
];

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
