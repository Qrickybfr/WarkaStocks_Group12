export type QueryFilters = Record<string, string | number | boolean | null | undefined>;

export const queryKeys = {
  session: ["session"] as const,

  // Inventory & catalog (Kebron)
  products: ["products"] as const,
  productsList: (filters?: QueryFilters) => ["products", "list", filters ?? {}] as const,
  product: (id: string) => ["products", id] as const,

  stock: ["stock"] as const,
  stockList: (filters?: QueryFilters) => ["stock", "list", filters ?? {}] as const,
  stockByLocation: (locationId: string) => ["stock", "location", locationId] as const,
  stockMovements: (filters?: QueryFilters) => ["stock", "movements", filters ?? {}] as const,

  restock: ["restock"] as const,
  restockList: (filters?: QueryFilters) => ["restock", "list", filters ?? {}] as const,
  restockItem: (id: string) => ["restock", id] as const,

  import: ["import"] as const,
  importJobs: (filters?: QueryFilters) => ["import", "list", filters ?? {}] as const,
  importJob: (id: string) => ["import", id] as const,

  // Platform & reporting (Ezbel)
  dashboard: ["dashboard"] as const,
  notifications: ["dashboard", "notifications"] as const,
  dashboardSummary: (filters?: QueryFilters) => ["dashboard", "summary", filters ?? {}] as const,

  locations: ["locations"] as const,
  users: ["users"] as const,
  settings: ["settings"] as const,
  categories: ["categories"] as const,

  adminDashboard: ["admin", "dashboard"] as const,
  adminBusinesses: ["admin", "businesses"] as const,
  adminApprovals: ["admin", "approvals"] as const,
  adminPasswordResets: ["admin", "password-resets"] as const,
  adminMessages: ["admin", "messages"] as const,
  adminMessageThread: (id: string) => ["admin", "messages", id] as const,

  reports: ["reports"] as const,
  reportsList: (filters?: QueryFilters) => ["reports", "list", filters ?? {}] as const,
  report: (type: string, filters?: QueryFilters) => ["reports", type, filters ?? {}] as const,

  // Sales & purchasing (Lensa)
  orders: ["orders"] as const,
  ordersList: (filters?: QueryFilters) => ["orders", "list", filters ?? {}] as const,
  order: (id: string) => ["orders", id] as const,

  customers: ["customers"] as const,
  customersList: (filters?: QueryFilters) => ["customers", "list", filters ?? {}] as const,
  customer: (id: string) => ["customers", id] as const,
  customerOrders: (id: string) => ["customers", id, "orders"] as const,

  purchases: ["purchases"] as const,
  purchasesList: (filters?: QueryFilters) => ["purchases", "list", filters ?? {}] as const,
  purchase: (id: string) => ["purchases", id] as const,

  suppliers: ["suppliers"] as const,
  suppliersList: (filters?: QueryFilters) => ["suppliers", "list", filters ?? {}] as const,
  supplier: (id: string) => ["suppliers", id] as const,
} as const;

