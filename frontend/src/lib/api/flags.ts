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

function readAreaFlag(area: MockArea): string | undefined {
  switch (area) {
    case "PRODUCTS":
      return process.env.NEXT_PUBLIC_USE_MOCK_PRODUCTS;
    case "STOCK":
      return process.env.NEXT_PUBLIC_USE_MOCK_STOCK;
    case "ORDERS":
      return process.env.NEXT_PUBLIC_USE_MOCK_ORDERS;
    case "CUSTOMERS":
      return process.env.NEXT_PUBLIC_USE_MOCK_CUSTOMERS;
    case "PURCHASES":
      return process.env.NEXT_PUBLIC_USE_MOCK_PURCHASES;
    case "SETTINGS":
      return process.env.NEXT_PUBLIC_USE_MOCK_SETTINGS;
    case "REPORTS":
      return process.env.NEXT_PUBLIC_USE_MOCK_REPORTS;
    case "ADMIN":
      return process.env.NEXT_PUBLIC_USE_MOCK_ADMIN;
    case "CHAT":
      return process.env.NEXT_PUBLIC_USE_MOCK_CHAT;
  }
}

/**
 * Returns true when an area should use the temporary mock store.
 * Unset flags default to true (mock) until the corresponding slice is accepted.
 */
export function useMockArea(area: MockArea): boolean {
  const raw = readAreaFlag(area)?.trim().toLowerCase();
  if (raw === "false" || raw === "0") return false;
  return true;
}
