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
  // Step 1: Owner Information
  firstName: string;
  lastName: string;
  workEmail: string;
  countryCode: string;
  phoneNumber: string;
  corporateRole: string;
  nationalId: string;
  // Step 2: Business & License
  legalCompanyName: string;
  companyWebsite?: string;
  registeredAddress: string;
  city: string;
  postalCode: string;
  country: string;
  tradeLicenseNumber?: string;
  tradeLicenseExpiry?: string;
  tradeLicenseFile?: TradeLicenseFileMeta | null;
  // Step 3: Digital Signature
  digitalSignature: string;
}

export const STORAGE_KEY = "warka_business_applications_v1";

export const INITIAL_APPLICATIONS: BusinessApplicationRecord[] = [
  {
    id: "app-1",
    applicationCode: "#APP-2026-8812",
    submittedAt: "2026-12-14T10:30:00Z",
    submittedLabel: "Today",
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
    id: "app-2",
    applicationCode: "#APP-2026-8540",
    submittedAt: "2026-12-13T14:15:00Z",
    submittedLabel: "1d ago",
    status: "PENDING_MOTI",
    firstName: "Almaz",
    lastName: "Worku",
    workEmail: "almaz@addiswholesale.et",
    countryCode: "+251",
    phoneNumber: "91 288 4410",
    corporateRole: "Managing Director / Founder",
    nationalId: "ID-66701-540B",
    legalCompanyName: "Addis Wholesale Trading Co",
    companyWebsite: "https://addiswholesale.et",
    registeredAddress: "Bole Sub-City, Woreda 03, Edna Mall Rd",
    city: "Addis Ababa",
    postalCode: "1000",
    country: "Ethiopia",
    tradeLicenseNumber: "ET/AA/009/2023/007124",
    tradeLicenseExpiry: "2027-09-15",
    tradeLicenseFile: {
      name: "Addis_Wholesale_Trade_Cert.pdf",
      size: 1_843_200,
      type: "application/pdf",
    },
    digitalSignature: "Almaz Worku",
  },
  {
    id: "app-3",
    applicationCode: "#APP-2026-8528",
    submittedAt: "2026-12-12T09:40:00Z",
    submittedLabel: "2d ago",
    status: "IN_REVIEW",
    firstName: "Henok",
    lastName: "Tsegaye",
    workEmail: "henok@bolegeneral.et",
    countryCode: "+251",
    phoneNumber: "91 402 3319",
    corporateRole: "Authorized Representative",
    nationalId: "ID-90211-922C",
    legalCompanyName: "Bole General Trading",
    companyWebsite: "",
    registeredAddress: "Kirkos Sub-City, Woreda 02, Olympia Area",
    city: "Addis Ababa",
    postalCode: "1000",
    country: "Ethiopia",
    tradeLicenseNumber: "ET/AA/012/2024/001920",
    tradeLicenseExpiry: "2027-03-20",
    tradeLicenseFile: {
      name: "Bole_General_Registration.pdf",
      size: 1_120_400,
      type: "application/pdf",
    },
    digitalSignature: "Henok Tsegaye",
  },
  {
    id: "app-4",
    applicationCode: "#APP-2026-8514",
    submittedAt: "2026-12-11T16:10:00Z",
    submittedLabel: "3d ago",
    status: "AWAITING_REVIEW",
    flagged: true,
    firstName: "Selam",
    lastName: "Abera",
    workEmail: "s.abera@awashpharma.et",
    countryCode: "+251",
    phoneNumber: "91 811 7742",
    corporateRole: "Chief Operating Officer",
    nationalId: "ID-88920-291D",
    legalCompanyName: "Awash Pharma Supplies",
    companyWebsite: "https://awashpharma.et",
    registeredAddress: "Yeka Sub-City, Woreda 08, Megenagna",
    city: "Addis Ababa",
    postalCode: "1000",
    country: "Ethiopia",
    tradeLicenseNumber: "",
    tradeLicenseExpiry: "",
    tradeLicenseFile: null,
    digitalSignature: "Selam Abera",
  },
  {
    id: "app-5",
    applicationCode: "#APP-2026-8497",
    submittedAt: "2026-12-10T11:20:00Z",
    submittedLabel: "4d ago",
    status: "AWAITING_REVIEW",
    firstName: "Biruk",
    lastName: "Kebede",
    workEmail: "biruk@shegertextile.et",
    countryCode: "+251",
    phoneNumber: "91 655 0932",
    corporateRole: "General Manager",
    nationalId: "ID-88811-364E",
    legalCompanyName: "Sheger Textile & Apparel Mills",
    companyWebsite: "https://shegertextile.et",
    registeredAddress: "Oromia Industrial Zone, Plot 14",
    city: "Adama",
    postalCode: "1888",
    country: "Ethiopia",
    tradeLicenseNumber: "ET/OR/004/2022/008914",
    tradeLicenseExpiry: "2027-11-01",
    tradeLicenseFile: {
      name: "Sheger_Textile_License.pdf",
      size: 3_012_000,
      type: "application/pdf",
    },
    digitalSignature: "Biruk Kebede",
  },
  {
    id: "app-6",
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
    id: "app-7",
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
    id: "app-8",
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
    // ignore storage quota or privacy-mode errors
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

  // Sync pending registration check used by /login if email matches
  const target = updated.find((item) => item.id === id);
  if (target && typeof window !== "undefined") {
    try {
      const pendingRaw = localStorage.getItem("warka_pending_registration");
      if (pendingRaw) {
        const pending = JSON.parse(pendingRaw) as { email?: string };
        if (
          pending.email &&
          pending.email.toLowerCase() === target.workEmail.toLowerCase()
        ) {
          localStorage.setItem(
            "warka_pending_registration",
            JSON.stringify({
              email: target.workEmail.toLowerCase(),
              companyName: target.legalCompanyName,
              status:
                status === "APPROVED"
                  ? "ACTIVE"
                  : status === "SUSPENDED"
                    ? "SUSPENDED"
                    : "REJECTED",
            }),
          );
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  return updated;
}

export function isPendingStatus(status: ApprovalQueueStatus) {
  return (
    status === "AWAITING_REVIEW" ||
    status === "PENDING_MOTI" ||
    status === "IN_REVIEW"
  );
}
