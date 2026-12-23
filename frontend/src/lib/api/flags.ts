export type MockArea =
  | "PRODUCTS"
  | "STOCK"
  | "ORDERS"
  | "CUSTOMERS"
  | "PURCHASES"
  | "SETTINGS"
  | "REPORTS"
  | "ADMIN"
  | "CHAT";

const AREA_FLAG_VALUES: Record<MockArea, string | undefined> = {
  PRODUCTS: process.env.NEXT_PUBLIC_USE_MOCK_PRODUCTS,
  STOCK: process.env.NEXT_PUBLIC_USE_MOCK_STOCK,
  ORDERS: process.env.NEXT_PUBLIC_USE_MOCK_ORDERS,
  CUSTOMERS: process.env.NEXT_PUBLIC_USE_MOCK_CUSTOMERS,
  PURCHASES: process.env.NEXT_PUBLIC_USE_MOCK_PURCHASES,
  SETTINGS: process.env.NEXT_PUBLIC_USE_MOCK_SETTINGS,
  REPORTS: process.env.NEXT_PUBLIC_USE_MOCK_REPORTS,
  ADMIN: process.env.NEXT_PUBLIC_USE_MOCK_ADMIN,
  CHAT: process.env.NEXT_PUBLIC_USE_MOCK_CHAT,
};

/**
 * Returns true when an area should use the temporary mock store.
 * Unset flags default to true (mock) until the corresponding slice is accepted.
 */
export function useMockArea(area: MockArea): boolean {
  const raw = AREA_FLAG_VALUES[area]?.trim().toLowerCase();
  if (raw === "false" || raw === "0") return false;
  return true;
}
