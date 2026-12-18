export type ApplicationStatus = "PENDING" | "APPROVED" | "SUSPENDED";

export type TrendPeriod = "1M" | "3M" | "6M" | "1Y";

export interface AdminRegistrationRecord {
  id: string;
  applicationCode: string;
  initials: string;
  businessName: string;
  ownerName: string;
  ownerEmail: string;
  sector: string;
  registrationDate: string;
  status: ApplicationStatus;
}

export interface RegistrationTrendPoint {
  label: string;
  approved: number;
  prior: number;
}

export const ADMIN_TRENDS: Record<TrendPeriod, RegistrationTrendPoint[]> = {
  "1M": [
    { label: "Wk 1", approved: 42, prior: 30 },
    { label: "Wk 2", approved: 58, prior: 38 },
    { label: "Wk 3", approved: 51, prior: 44 },
    { label: "Wk 4", approved: 76, prior: 49 },
  ],
  "3M": [
    { label: "Oct", approved: 165, prior: 120 },
    { label: "Nov", approved: 218, prior: 156 },
    { label: "Dec", approved: 274, prior: 185 },
  ],
  "6M": [
    { label: "Jul", approved: 140, prior: 112 },
    { label: "Aug", approved: 195, prior: 142 },
    { label: "Sep", approved: 252, prior: 168 },
    { label: "Oct", approved: 230, prior: 184 },
    { label: "Nov", approved: 288, prior: 196 },
    { label: "Dec", approved: 312, prior: 215 },
  ],
  "1Y": [
    { label: "Q1", approved: 410, prior: 290 },
    { label: "Q2", approved: 530, prior: 375 },
    { label: "Q3", approved: 645, prior: 460 },
    { label: "Q4", approved: 780, prior: 540 },
  ],
};

export const INITIAL_REGISTRATIONS: AdminRegistrationRecord[] = [
  {
    id: "reg-1",
    applicationCode: "#APP-38829",
    initials: "GM",
    businessName: "GoldMart Commodities PLC",
    ownerName: "Dawit Tesfaye",
    ownerEmail: "dawit@goldmartplc.et",
    sector: "Wholesale & Distribution",
    registrationDate: "Dec 14, 2026",
    status: "PENDING",
  },
  {
    id: "reg-2",
    applicationCode: "#APP-73289",
    initials: "AW",
    businessName: "Addis Wholesale Corp",
    ownerName: "Selamawit Bekele",
    ownerEmail: "selam@addiswholesale.et",
    sector: "Consumer Retail",
    registrationDate: "Dec 13, 2026",
    status: "APPROVED",
  },
  {
    id: "reg-3",
    applicationCode: "#APP-91024",
    initials: "EI",
    businessName: "Ethio Industrial Supplies Ltd",
    ownerName: "Yohannes Alemu",
    ownerEmail: "y.alemu@ethioindustrial.com",
    sector: "Industrial Equipment",
    registrationDate: "Dec 12, 2026",
    status: "APPROVED",
  },
  {
    id: "reg-4",
    applicationCode: "#APP-84201",
    initials: "SP",
    businessName: "Sheger Pharmaceuticals S.C.",
    ownerName: "Hanna Girma",
    ownerEmail: "hgirma@shegerpharma.et",
    sector: "Healthcare & Medical",
    registrationDate: "Dec 11, 2026",
    status: "PENDING",
  },
  {
    id: "reg-5",
    applicationCode: "#APP-61904",
    initials: "GT",
    businessName: "Gonder Market Traders Assoc.",
    ownerName: "Mulugeta Tadesse",
    ownerEmail: "mulugeta@gondermarket.et",
    sector: "Agricultural Supply",
    registrationDate: "Dec 09, 2026",
    status: "SUSPENDED",
  },
  {
    id: "reg-6",
    applicationCode: "#APP-55118",
    initials: "BM",
    businessName: "Bole Electronics & Mobile",
    ownerName: "Abebe Kebede",
    ownerEmail: "abebe@bolemobile.et",
    sector: "Electronics Retail",
    registrationDate: "Dec 08, 2026",
    status: "APPROVED",
  },
];

export const BASE_TOTALS = {
  totalBusinesses: 148,
  pendingApplications: 14,
  approvedBusinesses: 126,
  suspendedBusinesses: 8,
} as const;
