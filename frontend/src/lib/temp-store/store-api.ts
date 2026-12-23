// TEMPORARY: replace with real API calls at backend integration

import { fromCents, lineTotal, sum, toCents } from "@/components/orders/cents";
import { normalizeProductName } from "@/components/products/ProductFormFields";
import {
  buildBusinessReport,
  type BusinessReportData,
  type BusinessReportDays,
} from "@/components/reports/buildBusinessReport";
import type { SalesReportData } from "@/components/reports/SalesReport";
import type { StockReportData } from "@/components/reports/StockReport";
import type { AdminChatThread } from "@/lib/admin-chat-store";
import type {
  ApprovalQueueStatus,
  BusinessApplicationRecord,
} from "@/lib/business-applications-store";
import { getUserRoles, resolveActiveRole } from "@/lib/permissions";
import {
  generateTemporaryStaffPassword,
  hashStaffPassword,
  verifyStoredPassword,
} from "@/lib/temp-store/password";
import {
  getActiveBusinessId,
  getActiveTempSession,
  refreshTempSessionCookie,
  setTempCurrentBranch,
} from "@/lib/temp-store/session-store";
import {
  createTempApiError,
  readTempDatabase,
  readTempSession,
  TEMP_SESSION_COOKIE,
  tempDelay,
  writeTempDatabase,
  writeTempSession,
  type TempBusinessSettings,
  type TempDatabase,
} from "@/lib/temp-store/storage";
import type {
  Customer,
  PurchaseOrder,
  PurchaseOrderItem,
  SalesOrder,
  Supplier,
} from "@/types/commerce";
import type {
  Category,
  Product,
  StockLevel,
  StockMovement,
} from "@/types/inventory";
import type { Business, BusinessStatus, Location, Role, User } from "@/types/platform";

function requireBusinessId(explicitBusinessId?: string | null): string {
  const id = explicitBusinessId ?? getActiveBusinessId();
  if (!id) {
    throw createTempApiError("UNAUTHENTICATED");
  }
  return id;
}

function enforceStaffBranch(locationId: string) {
  const session = getActiveTempSession();
  if (
    session &&
    session.role !== "BUSINESS_ADMIN" &&
    session.locationId &&
    session.locationId !== locationId
  ) {
    throw createTempApiError(
      "FORBIDDEN",
      "You can only perform this action in your assigned branch.",
    );
  }
}

function getStockQty(
  db: TempDatabase,
  businessId: string,
  productId: string,
  locationId: string,
): number {
  return (
    db.stockLevels.find(
      (s) =>
        s.businessId === businessId &&
        s.productId === productId &&
        s.locationId === locationId,
    )?.quantity ?? 0
  );
}

function upsertStockQty(
  db: TempDatabase,
  businessId: string,
  productId: string,
  locationId: string,
  nextQty: number,
): (StockLevel & { businessId: string })[] {
  const exists = db.stockLevels.some(
    (s) =>
      s.businessId === businessId &&
      s.productId === productId &&
      s.locationId === locationId,
  );
  if (exists) {
    return db.stockLevels.map((s) =>
      s.businessId === businessId &&
      s.productId === productId &&
      s.locationId === locationId
        ? { ...s, quantity: nextQty }
        : s,
    );
  }
  return [
    ...db.stockLevels,
    { businessId, productId, locationId, quantity: nextQty },
  ];
}

// ---- Admin APIs ----------------------------------------------------------
export async function listTempApplications(): Promise<
  BusinessApplicationRecord[]
> {
  await tempDelay();
  return readTempDatabase().applications;
}

export async function listTempBusinesses(): Promise<Business[]> {
  await tempDelay();
  return readTempDatabase().businesses;
}

export async function updateTempBusinessApproval(
  id: string,
  nextStatus: ApprovalQueueStatus,
): Promise<BusinessApplicationRecord> {
  await tempDelay();
  const db = readTempDatabase();
  const target = db.applications.find((a) => a.id === id);
  if (!target) {
    throw createTempApiError("NOT_FOUND");
  }

  const businessStatus: BusinessStatus =
    nextStatus === "APPROVED"
      ? "ACTIVE"
      : nextStatus === "SUSPENDED" || nextStatus === "REJECTED"
        ? "SUSPENDED"
        : "PENDING";

  const updatedApps = db.applications.map((a) =>
    a.id === id ? { ...a, status: nextStatus } : a,
  );
  const updatedBusinesses = db.businesses.map((b) =>
    b.id === id ? { ...b, status: businessStatus } : b,
  );

  writeTempDatabase({
    ...db,
    applications: updatedApps,
    businesses: updatedBusinesses,
  });

  return updatedApps.find((a) => a.id === id)!;
}

export async function getTempAdminDashboard() {
  await tempDelay();
  const db = readTempDatabase();
  const pendingApplications = db.applications.filter(
    (a) =>
      a.status === "AWAITING_REVIEW" ||
      a.status === "PENDING_MOTI" ||
      a.status === "IN_REVIEW",
  ).length;
  const approvedBusinesses = db.businesses.filter(
    (b) => b.status === "ACTIVE",
  ).length;
  const suspendedBusinesses = db.businesses.filter(
    (b) => b.status === "SUSPENDED",
  ).length;

  return {
    counts: {
      totalBusinesses: db.businesses.length,
      pendingApplications,
      approvedBusinesses,
      suspendedBusinesses,
    },
    applications: db.applications,
  };
}

// ---- Locations & Staff (Business Settings) -------------------------------
export async function listTempLocations(
  businessId?: string | null,
): Promise<Location[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  return readTempDatabase()
    .locations.filter((l) => l.businessId === bizId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createTempLocation(
  input: Omit<Location, "id">,
  businessId?: string | null,
): Promise<Location> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const normalizedName = input.name.trim().toLowerCase();
  if (
    db.locations.some(
      (l) =>
        l.businessId === bizId &&
        l.name.trim().toLowerCase() === normalizedName,
    )
  ) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "A branch with this name already exists.",
    );
  }

  const created = {
    id: crypto.randomUUID(),
    businessId: bizId,
    name: input.name.trim(),
    type: input.type,
    address: input.address?.trim() || undefined,
    phone: input.phone?.trim() || undefined,
    isActive: input.isActive !== false,
  };
  writeTempDatabase({ ...db, locations: [...db.locations, created] });
  return created;
}

export async function updateTempLocation(
  id: string,
  input: Partial<Omit<Location, "id">>,
  businessId?: string | null,
): Promise<Location> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const target = db.locations.find(
    (l) => l.id === id && l.businessId === bizId,
  );
  if (!target) throw createTempApiError("NOT_FOUND");

  if (typeof input.name === "string") {
    const normalizedName = input.name.trim().toLowerCase();
    if (
      db.locations.some(
        (l) =>
          l.businessId === bizId &&
          l.id !== id &&
          l.name.trim().toLowerCase() === normalizedName,
      )
    ) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "A branch with this name already exists.",
      );
    }
  }

  if (input.isActive === false && target.isActive !== false) {
    const activeLocations = db.locations.filter(
      (l) => l.businessId === bizId && l.isActive !== false,
    );
    if (activeLocations.length <= 1) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "You cannot deactivate the last remaining active branch.",
      );
    }

    const hasStock = db.stockLevels.some(
      (s) => s.businessId === bizId && s.locationId === id && s.quantity > 0,
    );
    if (hasStock) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "Transfer all stock out of this branch before deactivating it.",
      );
    }

    const hasActiveStaff = db.users.some(
      (u) => u.businessId === bizId && u.locationId === id && u.isActive,
    );
    if (hasActiveStaff) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "Reassign all active staff members from this branch before deactivating it.",
      );
    }
  }

  const updated = {
    ...target,
    ...input,
    name: typeof input.name === "string" ? input.name.trim() : target.name,
    address:
      input.address !== undefined
        ? input.address.trim() || undefined
        : target.address,
    phone:
      input.phone !== undefined
        ? input.phone.trim() || undefined
        : target.phone,
  };
  writeTempDatabase({
    ...db,
    locations: db.locations.map((l) => (l.id === id ? updated : l)),
  });

  const session = getActiveTempSession();
  if (input.isActive === false && session?.locationId === id) {
    setTempCurrentBranch(null);
  }

  return updated;
}

export async function deleteTempLocation(
  id: string,
  businessId?: string | null,
): Promise<void> {
  await updateTempLocation(id, { isActive: false }, businessId);
}

function toPublicUser(record: {
  id: string;
  businessId: string | null;
  locationId?: string | null;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt?: string;
}): User {
  const roles = getUserRoles(record);
  return {
    id: record.id,
    businessId: record.businessId,
    locationId: record.locationId ?? null,
    name: record.name,
    email: record.email,
    role: roles[0],
    roles,
    isActive: record.isActive,
    createdAt: record.createdAt,
  };
}

export async function listTempUsers(
  businessId?: string | null,
): Promise<User[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  return readTempDatabase()
    .users.filter((u) => u.businessId === bizId)
    .map(toPublicUser);
}

export async function createTempStaffUser(
  input: {
    name: string;
    email: string;
    role?: Role;
    roles?: Role[];
    locationId?: string | null;
  },
  businessId?: string | null,
): Promise<{ user: User; temporaryPassword: string }> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const email = input.email.trim().toLowerCase();

  if (db.users.some((u) => u.email.trim().toLowerCase() === email)) {
    throw createTempApiError("DUPLICATE_EMAIL");
  }

  const rawRoles = input.roles?.length
    ? input.roles
    : input.role
      ? [input.role]
      : [];
  const normalizedRoles = Array.from(
    new Set(
      rawRoles.filter(
        (r): r is Role =>
          r === "BUSINESS_ADMIN" || r === "STOREKEEPER" || r === "SALES_REP",
      ),
    ),
  );
  if (normalizedRoles.length === 0) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "Please select at least one role.",
    );
  }
  const primaryRole = normalizedRoles[0];

  const activeLocations = db.locations
    .filter((l) => l.businessId === bizId && l.isActive !== false)
    .sort((a, b) => a.name.localeCompare(b.name));
  const resolvedLocationId =
    primaryRole === "BUSINESS_ADMIN"
      ? null
      : input.locationId && activeLocations.some((l) => l.id === input.locationId)
        ? input.locationId
        : (activeLocations[0]?.id ?? null);

  const { plain, hash } = await generateTemporaryStaffPassword();
  const created = {
    id: crypto.randomUUID(),
    businessId: bizId,
    locationId: resolvedLocationId,
    name: input.name.trim(),
    email,
    passwordHash: hash,
    role: primaryRole,
    roles: normalizedRoles,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  writeTempDatabase({ ...db, users: [...db.users, created] });
  return { user: toPublicUser(created), temporaryPassword: plain };
}

export async function resetTempStaffPassword(
  id: string,
  businessId?: string | null,
): Promise<{ temporaryPassword: string }> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const target = db.users.find((u) => u.id === id && u.businessId === bizId);
  if (!target) throw createTempApiError("NOT_FOUND");
  if (target.role === "BUSINESS_ADMIN" || !target.isActive) {
    throw createTempApiError(
      "FORBIDDEN",
      "Cannot reset password for an inactive or owner account.",
    );
  }

  const { plain, hash } = await generateTemporaryStaffPassword(
    target.passwordHash,
  );
  const updated = {
    ...target,
    password: undefined,
    passwordHash: hash,
  };
  writeTempDatabase({
    ...db,
    users: db.users.map((u) => (u.id === id ? updated : u)),
  });
  return { temporaryPassword: plain };
}

export async function updateTempStaffUser(
  id: string,
  input: Partial<{
    name: string;
    role: Role;
    roles: Role[];
    isActive: boolean;
    locationId: string | null;
  }>,
  businessId?: string | null,
): Promise<User> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const target = db.users.find((u) => u.id === id && u.businessId === bizId);
  if (!target) throw createTempApiError("NOT_FOUND");

  let nextRoles = getUserRoles(target);
  if (input.roles !== undefined || input.role !== undefined) {
    if (target.role === "BUSINESS_ADMIN") {
      throw createTempApiError(
        "FORBIDDEN",
        "The owner account role cannot be changed.",
      );
    }
    const candidate = input.roles ?? (input.role ? [input.role] : []);
    const valid = Array.from(
      new Set(
        candidate.filter(
          (r): r is Role => r === "STOREKEEPER" || r === "SALES_REP",
        ),
      ),
    );
    if (valid.length === 0) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "At least one staff role must remain.",
      );
    }
    nextRoles = valid;
  }

  const updated = {
    ...target,
    ...input,
    role: nextRoles[0],
    roles: nextRoles,
  };
  writeTempDatabase({
    ...db,
    users: db.users.map((u) => (u.id === id ? updated : u)),
  });

  // If the updated user is currently signed in, update their session & cookie so removed roles fall back immediately
  const activeSession = readTempSession();
  if (activeSession && activeSession.userId === id) {
    const nextActive = resolveActiveRole(
      nextRoles[0],
      activeSession.activeRole,
      nextRoles,
    );
    const nextSession = {
      ...activeSession,
      role: nextRoles[0],
      roles: nextRoles,
      activeRole: nextActive,
    };
    writeTempSession(nextSession);
    if (typeof document !== "undefined") {
      const auth = {
        role: nextActive,
        realRole: nextRoles[0],
        realRoles: nextRoles,
        userName: updated.name,
        locationId: nextSession.locationId,
        mustChangePassword: nextSession.mustChangePassword,
        business: null,
      };
      const biz = db.businesses.find((b) => b.id === bizId);
      if (biz) {
        Object.assign(auth, {
          business: { id: biz.id, name: biz.name, status: biz.status },
        });
      }
      document.cookie = `${TEMP_SESSION_COOKIE}=${encodeURIComponent(JSON.stringify(auth))}; path=/; max-age=86400; samesite=lax`;
    }
  }

  return toPublicUser(updated);
}

// ---- Categories & Products -----------------------------------------------
export async function listTempCategories(
  businessId?: string | null,
): Promise<Category[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  return readTempDatabase().categories.filter((c) => c.businessId === bizId);
}

export async function createTempCategory(
  name: string,
  businessId?: string | null,
): Promise<Category> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const trimmed = name.trim();
  if (!trimmed) {
    throw {
      error: {
        code: "VALIDATION_FAILED",
        message: "Category name is required.",
      },
    };
  }
  const db = readTempDatabase();
  const existing = db.categories.find(
    (c) =>
      c.businessId === bizId &&
      c.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (existing) return existing;
  const created = {
    id: crypto.randomUUID(),
    businessId: bizId,
    name: trimmed,
  };
  writeTempDatabase({ ...db, categories: [...db.categories, created] });
  return created;
}

export async function listTempProducts(
  businessId?: string | null,
): Promise<Product[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  return readTempDatabase().products.filter((p) => p.businessId === bizId);
}

export async function createTempProduct(
  input: Omit<Product, "id" | "isActive"> & {
    openingStock?: number;
    openingLocationId?: string | null;
  },
  businessId?: string | null,
): Promise<Product> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const skuLower = input.sku.trim().toLowerCase();

  if (
    db.products.some(
      (p) =>
        p.businessId === bizId &&
        p.isActive !== false &&
        p.sku.trim().toLowerCase() === skuLower,
    )
  ) {
    throw createTempApiError("DUPLICATE_SKU");
  }

  const normalizedName = normalizeProductName(input.name);
  if (
    db.products.some(
      (p) =>
        p.businessId === bizId &&
        p.isActive !== false &&
        normalizeProductName(p.name) === normalizedName,
    )
  ) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "A product with this name already exists.",
    );
  }

  const openingQty = input.openingStock ?? 0;
  if (!Number.isInteger(openingQty) || openingQty < 0) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "Opening stock must be a non-negative whole number.",
    );
  }

  let nextStock = db.stockLevels;
  let nextMovements = db.movements;

  const productId = crypto.randomUUID();
  const { openingStock: _openingStock, openingLocationId: _openingLoc, ...productFields } =
    input;

  if (openingQty > 0) {
    const activeLocations = db.locations.filter(
      (l) => l.businessId === bizId && l.isActive !== false,
    );
    const targetLocationId =
      input.openingLocationId &&
      activeLocations.some((l) => l.id === input.openingLocationId)
        ? input.openingLocationId
        : activeLocations[0]?.id;

    if (!targetLocationId) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "No active branch found for opening stock.",
      );
    }

    enforceStaffBranch(targetLocationId);

    const existingQty = getStockQty(db, bizId, productId, targetLocationId);
    nextStock = upsertStockQty(
      db,
      bizId,
      productId,
      targetLocationId,
      existingQty + openingQty,
    );
    const movement: StockMovement & { businessId: string } = {
      id: crypto.randomUUID(),
      businessId: bizId,
      productId,
      locationId: targetLocationId,
      type: "OPENING_IMPORT",
      quantity: openingQty,
      note: "Opening stock",
      createdAt: new Date().toISOString(),
    };
    nextMovements = [movement, ...db.movements];
  }

  const created: Product & { businessId: string } = {
    ...productFields,
    id: productId,
    businessId: bizId,
    sku: input.sku.trim(),
    name: input.name.trim(),
    unit: input.unit.trim(),
    isActive: true,
  };
  writeTempDatabase({
    ...db,
    products: [created, ...db.products],
    stockLevels: nextStock,
    movements: nextMovements,
  });
  return created;
}

export async function updateTempProduct(
  id: string,
  input: Partial<Omit<Product, "id">>,
  businessId?: string | null,
): Promise<Product> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const target = db.products.find(
    (p) => p.id === id && p.businessId === bizId,
  );
  if (!target) throw createTempApiError("NOT_FOUND");

  if (input.sku) {
    const skuLower = input.sku.trim().toLowerCase();
    if (
      db.products.some(
        (p) =>
          p.businessId === bizId &&
          p.id !== id &&
          p.isActive !== false &&
          p.sku.trim().toLowerCase() === skuLower,
      )
    ) {
      throw createTempApiError("DUPLICATE_SKU");
    }
  }

  if (input.name) {
    const normalizedName = normalizeProductName(input.name);
    if (
      db.products.some(
        (p) =>
          p.businessId === bizId &&
          p.id !== id &&
          p.isActive !== false &&
          normalizeProductName(p.name) === normalizedName,
      )
    ) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "A product with this name already exists.",
      );
    }
  }

  const updated = { ...target, ...input };
  writeTempDatabase({
    ...db,
    products: db.products.map((p) => (p.id === id ? updated : p)),
  });
  return updated;
}

export async function deleteTempProduct(
  id: string,
  businessId?: string | null,
): Promise<void> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const exists = db.products.some(
    (p) => p.id === id && p.businessId === bizId,
  );
  if (!exists) throw createTempApiError("NOT_FOUND");

  writeTempDatabase({
    ...db,
    products: db.products.filter(
      (p) => !(p.id === id && p.businessId === bizId),
    ),
    stockLevels: db.stockLevels.filter(
      (s) => !(s.productId === id && s.businessId === bizId),
    ),
    movements: db.movements.filter(
      (m) => !(m.productId === id && m.businessId === bizId),
    ),
  });
}

// ---- Stock Levels & Movements --------------------------------------------
export async function listTempStockLevels(
  businessId?: string | null,
): Promise<StockLevel[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  return readTempDatabase().stockLevels.filter((s) => s.businessId === bizId);
}

export async function listTempStockMovements(
  businessId?: string | null,
): Promise<StockMovement[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  return readTempDatabase().movements.filter((m) => m.businessId === bizId);
}

export async function transferTempStock(
  input: {
    productId: string;
    fromLocationId: string;
    toLocationId: string;
    quantity: number;
    reason?: string;
  },
  businessId?: string | null,
): Promise<void> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  enforceStaffBranch(input.fromLocationId);
  const db = readTempDatabase();

  if (input.quantity <= 0 || !Number.isInteger(input.quantity)) {
    throw createTempApiError("VALIDATION_FAILED");
  }

  const available = getStockQty(
    db,
    bizId,
    input.productId,
    input.fromLocationId,
  );
  if (available < input.quantity) {
    throw createTempApiError("INSUFFICIENT_STOCK", undefined, [
      {
        productId: input.productId,
        available,
        requested: input.quantity,
      },
    ]);
  }

  const destQty = getStockQty(db, bizId, input.productId, input.toLocationId);
  let nextStock = upsertStockQty(
    db,
    bizId,
    input.productId,
    input.fromLocationId,
    available - input.quantity,
  );
  nextStock = upsertStockQty(
    { ...db, stockLevels: nextStock },
    bizId,
    input.productId,
    input.toLocationId,
    destQty + input.quantity,
  );

  const now = new Date().toISOString();
  const outMove: StockMovement & { businessId: string } = {
    id: crypto.randomUUID(),
    businessId: bizId,
    productId: input.productId,
    locationId: input.fromLocationId,
    type: "TRANSFER_OUT",
    quantity: -input.quantity,
    note: input.reason,
    createdAt: now,
  };
  const inMove: StockMovement & { businessId: string } = {
    id: crypto.randomUUID(),
    businessId: bizId,
    productId: input.productId,
    locationId: input.toLocationId,
    type: "TRANSFER_IN",
    quantity: input.quantity,
    note: input.reason,
    createdAt: now,
  };

  writeTempDatabase({
    ...db,
    stockLevels: nextStock,
    movements: [inMove, outMove, ...db.movements],
  });
}

export async function adjustTempStock(
  input: {
    productId: string;
    locationId: string;
    quantity: number;
    type: "COUNT" | "DAMAGE";
    reason: string;
  },
  businessId?: string | null,
): Promise<void> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  enforceStaffBranch(input.locationId);
  const db = readTempDatabase();
  const current = getStockQty(db, bizId, input.productId, input.locationId);
  const nextQty =
    input.type === "DAMAGE" ? current - Math.abs(input.quantity) : input.quantity;

  if (nextQty < 0) {
    throw createTempApiError("INSUFFICIENT_STOCK", undefined, [
      {
        productId: input.productId,
        available: current,
        requested: Math.abs(input.quantity),
      },
    ]);
  }

  const delta = nextQty - current;
  const nextStock = upsertStockQty(
    db,
    bizId,
    input.productId,
    input.locationId,
    nextQty,
  );

  const movement: StockMovement & { businessId: string } = {
    id: crypto.randomUUID(),
    businessId: bizId,
    productId: input.productId,
    locationId: input.locationId,
    type: input.type === "DAMAGE" ? "DAMAGE" : "ADJUSTMENT",
    quantity: delta,
    note: input.reason,
    createdAt: new Date().toISOString(),
  };

  writeTempDatabase({
    ...db,
    stockLevels: nextStock,
    movements: [movement, ...db.movements],
  });
}

// ---- Customers & Sales Orders --------------------------------------------
export async function listTempCustomers(
  businessId?: string | null,
): Promise<Customer[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  return readTempDatabase().customers.filter((c) => c.businessId === bizId);
}

export async function createTempCustomer(
  input: Omit<Customer, "id">,
  businessId?: string | null,
): Promise<Customer> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const created = {
    id: crypto.randomUUID(),
    businessId: bizId,
    ...input,
  };
  writeTempDatabase({ ...db, customers: [created, ...db.customers] });
  return created;
}

export async function updateTempCustomer(
  id: string,
  input: Partial<Omit<Customer, "id">>,
  businessId?: string | null,
): Promise<Customer> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const target = db.customers.find(
    (c) => c.id === id && c.businessId === bizId,
  );
  if (!target) throw createTempApiError("NOT_FOUND");
  if (input.name) {
    const normalizedName = normalizeProductName(input.name);
    if (
      db.products.some(
        (p) =>
          p.businessId === bizId &&
          p.id !== id &&
          normalizeProductName(p.name) === normalizedName,
      )
    ) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "A product with this name already exists.",
      );
    }
  }

  const updated = { ...target, ...input };
  writeTempDatabase({
    ...db,
    customers: db.customers.map((c) => (c.id === id ? updated : c)),
  });
  return updated;
}

export async function listTempOrders(
  businessId?: string | null,
): Promise<SalesOrder[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const session = getActiveTempSession();
  const allOrders = db.orders.filter((o) => o.businessId === bizId);
  if (session && session.activeRole === "SALES_REP" && session.locationId) {
    return allOrders.filter((o) => o.locationId === session.locationId);
  }
  return allOrders;
}

export async function confirmTempSale(
  payload: {
    locationId: string;
    customerId: string | null;
    idempotencyKey: string;
    items: { productId: string; quantity: number }[];
  },
  businessId?: string | null,
): Promise<SalesOrder> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  enforceStaffBranch(payload.locationId);
  const db = readTempDatabase();
  const idemKey = `sale:${bizId}:${payload.idempotencyKey}`;

  if (idemKey in db.idempotencyResults) {
    return db.idempotencyResults[idemKey] as SalesOrder;
  }

  // Validate stock across all lines first
  const insufficient: {
    productId: string;
    available: number;
    requested: number;
  }[] = [];

  for (const item of payload.items) {
    const available = getStockQty(
      db,
      bizId,
      item.productId,
      payload.locationId,
    );
    if (available < item.quantity) {
      insufficient.push({
        productId: item.productId,
        available,
        requested: item.quantity,
      });
    }
  }

  if (insufficient.length > 0) {
    throw createTempApiError("INSUFFICIENT_STOCK", undefined, insufficient);
  }

  let nextStock = [...db.stockLevels];
  const newMovements: (StockMovement & { businessId: string })[] = [];
  const now = new Date().toISOString();

  const orderItems = payload.items.map((item) => {
    const product = db.products.find(
      (p) => p.id === item.productId && p.businessId === bizId,
    );
    const unitPrice = product?.price ?? "0.00";
    const total = lineTotal(unitPrice, item.quantity);

    const currentQty =
      nextStock.find(
        (s) =>
          s.businessId === bizId &&
          s.productId === item.productId &&
          s.locationId === payload.locationId,
      )?.quantity ?? 0;

    nextStock = upsertStockQty(
      { ...db, stockLevels: nextStock },
      bizId,
      item.productId,
      payload.locationId,
      currentQty - item.quantity,
    );

    newMovements.push({
      id: crypto.randomUUID(),
      businessId: bizId,
      productId: item.productId,
      locationId: payload.locationId,
      type: "SALE",
      quantity: -item.quantity,
      createdAt: now,
    });

    return {
      productId: item.productId,
      quantity: item.quantity,
      unitPrice,
      lineTotal: total,
    };
  });

  const nextSeq = (db.orderSeqByBusiness[bizId] ?? 0) + 1;
  const orderNo = `SO-${String(nextSeq).padStart(4, "0")}`;
  const orderTotal = sum(orderItems.map((i) => i.lineTotal));

  const order: SalesOrder & { businessId: string } = {
    id: crypto.randomUUID(),
    businessId: bizId,
    orderNo,
    customerId: payload.customerId,
    locationId: payload.locationId,
    status: "CONFIRMED",
    total: orderTotal,
    items: orderItems,
    createdAt: now,
  };

  writeTempDatabase({
    ...db,
    stockLevels: nextStock,
    movements: [...newMovements, ...db.movements],
    orders: [order, ...db.orders],
    orderSeqByBusiness: { ...db.orderSeqByBusiness, [bizId]: nextSeq },
    idempotencyResults: { ...db.idempotencyResults, [idemKey]: order },
  });

  return order;
}

export async function markTempOrderComplete(
  orderId: string,
  businessId?: string | null,
): Promise<SalesOrder> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const target = db.orders.find(
    (o) => o.id === orderId && o.businessId === bizId,
  );
  if (!target) throw createTempApiError("NOT_FOUND");
  if (target.status !== "CONFIRMED") {
    throw createTempApiError("INVALID_STATE_TRANSITION");
  }
  const updated = { ...target, status: "COMPLETED" as const };
  writeTempDatabase({
    ...db,
    orders: db.orders.map((o) => (o.id === orderId ? updated : o)),
  });
  return updated;
}

export async function cancelTempOrder(
  orderId: string,
  businessId?: string | null,
): Promise<SalesOrder> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const target = db.orders.find(
    (o) => o.id === orderId && o.businessId === bizId,
  );
  if (!target) throw createTempApiError("NOT_FOUND");
  if (target.status !== "PENDING" && target.status !== "CONFIRMED") {
    throw createTempApiError("ORDER_NOT_CANCELLABLE");
  }

  let stockLevels = [...db.stockLevels];
  const movements = [...db.movements];
  for (const item of target.items) {
    const existing = stockLevels.find(
      (s) =>
        s.businessId === bizId &&
        s.productId === item.productId &&
        s.locationId === target.locationId,
    );
    if (existing) {
      stockLevels = stockLevels.map((s) =>
        s.businessId === bizId &&
        s.productId === item.productId &&
        s.locationId === target.locationId
          ? { ...s, quantity: s.quantity + item.quantity }
          : s,
      );
    } else {
      stockLevels.push({
        businessId: bizId,
        productId: item.productId,
        locationId: target.locationId,
        quantity: item.quantity,
      });
    }
    movements.push({
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      businessId: bizId,
      productId: item.productId,
      locationId: target.locationId,
      type: "SALE_CANCEL",
      quantity: item.quantity,
      note: `Cancelled ${target.orderNo}`,
      createdAt: new Date().toISOString(),
    });
  }

  const updated = { ...target, status: "CANCELLED" as const };
  writeTempDatabase({
    ...db,
    stockLevels,
    movements,
    orders: db.orders.map((o) => (o.id === orderId ? updated : o)),
  });
  return updated;
}

// ---- Suppliers & Purchase Orders -----------------------------------------
export async function listTempSuppliers(
  businessId?: string | null,
): Promise<Supplier[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  return readTempDatabase().suppliers.filter((s) => s.businessId === bizId);
}

export async function createTempSupplier(
  input: { name: string; phone?: string; leadTimeDays: number },
  businessId?: string | null,
): Promise<Supplier> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const trimmed = input.name.trim();
  if (!trimmed) {
    throw createTempApiError("VALIDATION_FAILED", "Supplier name is required.");
  }
  const existing = db.suppliers.find(
    (s) =>
      s.businessId === bizId && s.name.trim().toLowerCase() === trimmed.toLowerCase(),
  );
  if (existing) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "A supplier with this name already exists.",
    );
  }
  const created: Supplier & { businessId: string } = {
    id: crypto.randomUUID(),
    businessId: bizId,
    name: trimmed,
    phone: input.phone?.trim() || undefined,
    leadTimeDays: input.leadTimeDays,
  };
  writeTempDatabase({
    ...db,
    suppliers: [created, ...db.suppliers],
  });
  return created;
}

export async function listTempPurchaseOrders(
  businessId?: string | null,
): Promise<PurchaseOrder[]> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const session = getActiveTempSession();
  const activeLocations = db.locations.filter(
    (l) => l.businessId === bizId && l.isActive !== false,
  );
  const restrictBranch =
    session &&
    session.activeRole !== "BUSINESS_ADMIN" &&
    activeLocations.length >= 2 &&
    session.locationId
      ? session.locationId
      : null;

  return db.purchaseOrders
    .filter(
      (p) =>
        p.businessId === bizId &&
        (!restrictBranch || p.locationId === restrictBranch),
    )
    .map((po) => {
      const rawStatus = po.status as string;
      const status: PurchaseOrder["status"] =
        rawStatus === "RECEIVED" || rawStatus === "CANCELLED"
          ? rawStatus
          : "PENDING";
      return {
        ...po,
        status,
        items: po.items.map((item) => ({
          ...item,
          name: item.name ?? "Product",
          sku: item.sku ?? "",
          categoryId: item.categoryId ?? null,
          unit: item.unit ?? "Unit",
          price: item.price ?? item.unitCost,
          reorderPoint: item.reorderPoint ?? 0,
        })),
      };
    });
}

export interface CreatePurchaseOrderInput {
  supplierName: string;
  supplierId?: string;
  locationId: string | null;
  expectedAt: string | null;
  items: {
    productId?: string;
    name: string;
    sku: string;
    categoryId: string | null;
    unit: string;
    price: string;
    unitCost: string;
    reorderPoint: number;
    leadTimeDays?: number;
    imageUrl?: string;
    quantityOrdered: number;
  }[];
}

export async function createTempPurchaseOrder(
  payload: CreatePurchaseOrderInput,
  businessId?: string | null,
): Promise<PurchaseOrder> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();

  const supplierName = payload.supplierName.trim();
  if (!supplierName) {
    throw createTempApiError("VALIDATION_FAILED", "Please enter a supplier.");
  }

  let supplier = db.suppliers.find(
    (s) =>
      s.businessId === bizId &&
      ((payload.supplierId && s.id === payload.supplierId) ||
        s.name.trim().toLowerCase() === supplierName.toLowerCase()),
  );
  const nextSuppliers = [...db.suppliers];
  if (!supplier) {
    const createdSupplier: Supplier & { businessId: string } = {
      id: crypto.randomUUID(),
      businessId: bizId,
      name: supplierName,
      leadTimeDays: 7,
    };
    supplier = createdSupplier;
    nextSuppliers.unshift(createdSupplier);
  }

  if (!payload.items.length) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "Add at least one item to the purchase order.",
    );
  }

  const seenNames = new Set<string>();
  for (const item of payload.items) {
    const normalized = normalizeProductName(item.name);
    if (!normalized) {
      throw createTempApiError("VALIDATION_FAILED", "Product name is required.");
    }
    if (seenNames.has(normalized)) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "Duplicate product names are not allowed in one purchase order.",
      );
    }
    seenNames.add(normalized);
    if (!Number.isInteger(item.quantityOrdered) || item.quantityOrdered < 1) {
      throw createTempApiError(
        "VALIDATION_FAILED",
        "Quantity ordered must be at least 1.",
      );
    }
  }

  const activeLocations = db.locations.filter(
    (l) => l.businessId === bizId && l.isActive !== false,
  );
  const resolvedLocationId =
    payload.locationId &&
    activeLocations.some((l) => l.id === payload.locationId)
      ? payload.locationId
      : activeLocations[0]?.id;

  if (!resolvedLocationId) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "No active branch found for this purchase order.",
    );
  }
  enforceStaffBranch(resolvedLocationId);

  const poItems: PurchaseOrderItem[] = payload.items.map((item) => {
    const matched = db.products.find(
      (p) =>
        p.businessId === bizId &&
        normalizeProductName(p.name) === normalizeProductName(item.name),
    );
    return {
      productId: matched?.id ?? item.productId,
      name: item.name.trim(),
      sku: item.sku.trim(),
      categoryId: item.categoryId || null,
      unit: item.unit.trim(),
      price: item.price.trim(),
      unitCost: item.unitCost.trim(),
      reorderPoint: item.reorderPoint,
      leadTimeDays: item.leadTimeDays ?? 0,
      imageUrl: item.imageUrl || undefined,
      quantityOrdered: item.quantityOrdered,
    };
  });

  const nextSeq = (db.poSeqByBusiness[bizId] ?? 0) + 1;
  const poNo = `PO-${String(nextSeq).padStart(4, "0")}`;

  const po: PurchaseOrder & { businessId: string } = {
    id: crypto.randomUUID(),
    businessId: bizId,
    poNo,
    supplierId: supplier.id,
    locationId: resolvedLocationId,
    status: "PENDING",
    expectedAt: payload.expectedAt ?? undefined,
    items: poItems,
  };

  try {
    writeTempDatabase({
      ...db,
      suppliers: nextSuppliers,
      purchaseOrders: [po, ...db.purchaseOrders],
      poSeqByBusiness: { ...db.poSeqByBusiness, [bizId]: nextSeq },
    });
  } catch {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "Storage limit reached. Try using smaller product images.",
    );
  }

  return po;
}

export async function cancelTempPurchaseOrder(
  id: string,
  businessId?: string | null,
): Promise<PurchaseOrder> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const target = db.purchaseOrders.find(
    (p) => p.id === id && p.businessId === bizId,
  );
  if (!target) throw createTempApiError("NOT_FOUND");

  if (target.status !== "PENDING") {
    throw createTempApiError("INVALID_STATE_TRANSITION");
  }

  const updated: PurchaseOrder & { businessId: string } = {
    ...target,
    status: "CANCELLED",
  };
  writeTempDatabase({
    ...db,
    purchaseOrders: db.purchaseOrders.map((p) => (p.id === id ? updated : p)),
  });
  return updated;
}

export async function receiveTempPurchaseOrder(
  id: string,
  payload: { idempotencyKey: string },
  businessId?: string | null,
): Promise<PurchaseOrder> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const idemKey = `receive:${bizId}:${id}:${payload.idempotencyKey}`;

  if (idemKey in db.idempotencyResults) {
    return db.idempotencyResults[idemKey] as PurchaseOrder;
  }

  const target = db.purchaseOrders.find(
    (p) => p.id === id && p.businessId === bizId,
  );
  if (!target) throw createTempApiError("NOT_FOUND");
  if (target.status !== "PENDING") {
    throw createTempApiError("INVALID_STATE_TRANSITION");
  }

  const activeLocations = db.locations.filter(
    (l) => l.businessId === bizId && l.isActive !== false,
  );
  const targetLocationId =
    target.locationId && activeLocations.some((l) => l.id === target.locationId)
      ? target.locationId
      : activeLocations[0]?.id;

  if (!targetLocationId) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "No active branch found for receiving.",
    );
  }
  enforceStaffBranch(targetLocationId);

  const nextProducts = [...db.products];
  let nextStock = [...db.stockLevels];
  const newMovements: (StockMovement & { businessId: string })[] = [];
  const now = new Date().toISOString();

  const updatedItems: PurchaseOrderItem[] = target.items.map((item) => {
    const normalized = normalizeProductName(item.name);
    const existingIndex = nextProducts.findIndex(
      (p) => p.businessId === bizId && normalizeProductName(p.name) === normalized,
    );

    let productId: string;

    if (existingIndex >= 0) {
      const existing = nextProducts[existingIndex];
      productId = existing.id;
      nextProducts[existingIndex] = {
        ...existing,
        costPrice: item.unitCost,
        imageUrl: existing.imageUrl || item.imageUrl,
        categoryId: existing.categoryId ?? item.categoryId ?? null,
        unit: existing.unit || item.unit,
        sku: existing.sku || item.sku,
      };
    } else {
      const skuLower = item.sku.trim().toLowerCase();
      if (
        nextProducts.some(
          (p) =>
            p.businessId === bizId &&
            p.sku.trim().toLowerCase() === skuLower,
        )
      ) {
        throw createTempApiError("DUPLICATE_SKU");
      }

      productId = crypto.randomUUID();
      const createdProduct: Product & { businessId: string } = {
        id: productId,
        businessId: bizId,
        categoryId: item.categoryId ?? null,
        sku: item.sku.trim(),
        name: item.name.trim(),
        unit: item.unit.trim(),
        price: item.price.trim(),
        costPrice: item.unitCost.trim(),
        reorderPoint: item.reorderPoint,
        leadTimeDays: item.leadTimeDays ?? 0,
        imageUrl: item.imageUrl || undefined,
        isActive: true,
      };
      nextProducts.unshift(createdProduct);
    }

    const currentQty =
      nextStock.find(
        (s) =>
          s.businessId === bizId &&
          s.productId === productId &&
          s.locationId === targetLocationId,
      )?.quantity ?? 0;

    nextStock = upsertStockQty(
      { ...db, stockLevels: nextStock },
      bizId,
      productId,
      targetLocationId,
      currentQty + item.quantityOrdered,
    );

    newMovements.push({
      id: crypto.randomUUID(),
      businessId: bizId,
      productId,
      locationId: targetLocationId,
      type: "PURCHASE_RECEIPT",
      quantity: item.quantityOrdered,
      note: target.poNo,
      createdAt: now,
    });

    return {
      ...item,
      productId,
    };
  });

  const updatedPo: PurchaseOrder & { businessId: string } = {
    ...target,
    locationId: targetLocationId,
    status: "RECEIVED",
    receivedAt: now,
    items: updatedItems,
  };

  try {
    writeTempDatabase({
      ...db,
      products: nextProducts,
      stockLevels: nextStock,
      movements: [...newMovements, ...db.movements],
      purchaseOrders: db.purchaseOrders.map((p) =>
        p.id === id ? updatedPo : p,
      ),
      idempotencyResults: { ...db.idempotencyResults, [idemKey]: updatedPo },
    });
  } catch {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "Storage limit reached. Try using smaller product images.",
    );
  }

  return updatedPo;
}

// ---- Derived Reports -----------------------------------------------------
export async function getTempBusinessReport(
  filters: { days?: BusinessReportDays; locationId?: string | null },
  businessId?: string | null,
): Promise<BusinessReportData> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();

  return buildBusinessReport({
    orders: db.orders.filter((o) => o.businessId === bizId),
    purchaseOrders: db.purchaseOrders.filter((p) => p.businessId === bizId),
    products: db.products.filter((p) => p.businessId === bizId),
    stockLevels: db.stockLevels.filter((s) => s.businessId === bizId),
    locations: db.locations.filter((l) => l.businessId === bizId),
    days: filters.days ?? 30,
    branchId: filters.locationId || "all",
  });
}

export async function getTempSalesReport(
  filters: { from?: string; to?: string; locationId?: string | null },
  businessId?: string | null,
): Promise<SalesReportData> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const session = getActiveTempSession();
  const enforcedLocationId =
    session && session.role !== "BUSINESS_ADMIN" && session.locationId
      ? session.locationId
      : filters.locationId;

  const orders = db.orders.filter((o) => {
    if (o.businessId !== bizId) return false;
    if (enforcedLocationId && o.locationId !== enforcedLocationId) return false;
    const dateStr = o.createdAt.slice(0, 10);
    if (filters.from && dateStr < filters.from) return false;
    if (filters.to && dateStr > filters.to) return false;
    return true;
  });

  const totalSales = sum(orders.map((o) => o.total));
  const orderCount = orders.length;
  const totalCents = toCents(totalSales);
  const averageOrder =
    orderCount > 0 ? fromCents(Math.round(totalCents / orderCount)) : "0.00";

  let unitsSold = 0;
  const dailyMap = new Map<string, { totalCents: number; orders: number }>();
  const productMap = new Map<
    string,
    { units: number; revCents: number }
  >();

  for (const order of orders) {
    const day = order.createdAt.slice(0, 10);
    const curDay = dailyMap.get(day) ?? { totalCents: 0, orders: 0 };
    curDay.totalCents += toCents(order.total);
    curDay.orders += 1;
    dailyMap.set(day, curDay);

    for (const item of order.items) {
      unitsSold += item.quantity;
      const curProd = productMap.get(item.productId) ?? {
        units: 0,
        revCents: 0,
      };
      curProd.units += item.quantity;
      curProd.revCents += toCents(item.lineTotal);
      productMap.set(item.productId, curProd);
    }
  }

  const daily = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, info]) => ({
      date,
      total: fromCents(info.totalCents),
      orders: info.orders,
    }));

  const topProducts = Array.from(productMap.entries())
    .map(([productId, info]) => {
      const product = db.products.find(
        (p) => p.id === productId && p.businessId === bizId,
      );
      return {
        productId,
        name: product?.name ?? productId,
        sku: product?.sku ?? "",
        units: info.units,
        revenue: fromCents(info.revCents),
      };
    })
    .sort((a, b) => toCents(b.revenue) - toCents(a.revenue));

  const orderRows = [...orders]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((order) => {
      const customer = order.customerId
        ? db.customers.find(
            (c) => c.id === order.customerId && c.businessId === bizId,
          )
        : undefined;
      return {
        orderId: order.id,
        orderNo: order.orderNo,
        customerName: customer?.name ?? "Walk-in customer",
        date: order.createdAt.slice(0, 10),
        units: order.items.reduce((sumUnits, item) => sumUnits + item.quantity, 0),
        total: order.total,
      };
    });

  return {
    summary: { totalSales, orderCount, averageOrder, unitsSold },
    daily,
    topProducts,
    orders: orderRows,
  };
}

export async function getTempStockReport(
  filters?: { locationId?: string | null },
  businessId?: string | null,
): Promise<StockReportData> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();

  const products = db.products.filter((p) => p.businessId === bizId);
  const allLocations = db.locations
    .filter((l) => l.businessId === bizId && l.isActive !== false)
    .sort((a, b) => a.name.localeCompare(b.name));
  const selectedLocationId = filters?.locationId || null;
  const locations = selectedLocationId
    ? allLocations.filter((l) => l.id === selectedLocationId)
    : allLocations;
  const stockLevels = db.stockLevels.filter(
    (s) =>
      s.businessId === bizId &&
      (!selectedLocationId || s.locationId === selectedLocationId),
  );

  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let totalValueCents = 0;

  const byLocation = locations.map((loc) => {
    const units = stockLevels
      .filter((s) => s.locationId === loc.id)
      .reduce((acc, s) => acc + s.quantity, 0);
    return {
      locationId: loc.id,
      locationName: loc.name,
      units,
    };
  });

  const rows: StockReportData["rows"] = [];

  for (const product of products) {
    const prodStocks = stockLevels.filter((s) => s.productId === product.id);
    const prodTotal = prodStocks.reduce((acc, s) => acc + s.quantity, 0);
    totalUnits += prodTotal;
    if (prodTotal === 0) outOfStockCount += 1;
    else if (prodTotal <= product.reorderPoint) lowStockCount += 1;
    totalValueCents += toCents(product.costPrice) * prodTotal;

    if (prodStocks.length === 0) {
      rows.push({
        productId: product.id,
        name: product.name,
        sku: product.sku,
        locationName: locations[0]?.name ?? "Unassigned",
        quantity: 0,
        reorderPoint: product.reorderPoint,
        costPrice: product.costPrice,
      });
    } else {
      for (const s of prodStocks) {
        const loc = locations.find((l) => l.id === s.locationId);
        rows.push({
          productId: product.id,
          name: product.name,
          sku: product.sku,
          locationName: loc?.name ?? s.locationId,
          quantity: s.quantity,
          reorderPoint: product.reorderPoint,
          costPrice: product.costPrice,
        });
      }
    }
  }

  return {
    summary: {
      productCount: products.length,
      totalUnits,
      lowStockCount,
      outOfStockCount,
      stockValueAtCost: fromCents(totalValueCents),
    },
    byLocation,
    rows,
  };
}

// ---- Owner Dashboard -----------------------------------------------------
export interface OwnerDashboardBranchRow {
  branchId: string;
  branchName: string;
  salesToday: string;
  salesPeriod: string;
  unitsInStock: number;
  lowStockCount: number;
}

export interface OwnerDashboardData {
  businessName: string;
  policyStatus: string;
  avgVerificationTime: string;
  stockGrowth: string;
  stats: {
    id: string;
    label: string;
    value: string;
    unit?: string;
    subtitle: string;
    tone: "success" | "neutral" | "warning";
    href?: string;
  }[];
  throughput: { day: string; inbound: number; outbound: number }[];
  attentionItems: { id: string; name: string; sku: string; left: number }[];
  categories: { label: string; percent: number }[];
  recentOrders: {
    orderNo: string;
    customer: string;
    status: "CONFIRMED" | "FULFILLED";
    amount: string;
  }[];
  byBranch: OwnerDashboardBranchRow[];
}

export async function getTempOwnerDashboard(
  locationId?: string | null,
  businessId?: string | null,
): Promise<OwnerDashboardData> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const business = db.businesses.find((b) => b.id === bizId);
  const selectedLocationId = locationId || null;

  const activeBranches = db.locations
    .filter((l) => l.businessId === bizId && l.isActive !== false)
    .sort((a, b) => a.name.localeCompare(b.name));

  const products = db.products.filter(
    (p) => p.businessId === bizId && p.isActive,
  );
  const categories = db.categories.filter((c) => c.businessId === bizId);
  const allStockLevels = db.stockLevels.filter((s) => s.businessId === bizId);
  const allOrders = db.orders.filter((o) => o.businessId === bizId);

  const stockLevels = selectedLocationId
    ? allStockLevels.filter((s) => s.locationId === selectedLocationId)
    : allStockLevels;
  const movements = db.movements.filter(
    (m) =>
      m.businessId === bizId &&
      (!selectedLocationId || m.locationId === selectedLocationId),
  );
  const orders = selectedLocationId
    ? allOrders.filter((o) => o.locationId === selectedLocationId)
    : allOrders;
  const customers = db.customers.filter((c) => c.businessId === bizId);

  const totalUnits = stockLevels.reduce((acc, s) => acc + s.quantity, 0);

  let stockValueCents = 0;
  const attentionItems: { id: string; name: string; sku: string; left: number }[] =
    [];
  for (const product of products) {
    const qty = stockLevels
      .filter((s) => s.productId === product.id)
      .reduce((acc, s) => acc + s.quantity, 0);
    stockValueCents += qty * toCents(product.costPrice);
    if (qty <= product.reorderPoint) {
      attentionItems.push({
        id: product.id,
        name: product.name,
        sku: product.sku,
        left: qty,
      });
    }
  }

  const totalSalesCents = orders.reduce(
    (acc, order) => acc + toCents(order.total),
    0,
  );

  // Weekly throughput (last 7 days)
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const today = new Date();
  const throughput: { day: string; inbound: number; outbound: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - i);
    const key = dt.toISOString().slice(0, 10);
    const dayLabel = dayLabels[dt.getDay()];
    const dayMovements = movements.filter((m) => m.createdAt.startsWith(key));
    const inbound = dayMovements
      .filter((m) => m.quantity > 0)
      .reduce((acc, m) => acc + m.quantity, 0);
    const outbound = dayMovements
      .filter((m) => m.quantity < 0)
      .reduce((acc, m) => acc + Math.abs(m.quantity), 0);
    throughput.push({ day: dayLabel, inbound, outbound });
  }

  // Category mix
  const categoryTotals = new Map<string, number>();
  for (const product of products) {
    const qty = stockLevels
      .filter((s) => s.productId === product.id)
      .reduce((acc, s) => acc + s.quantity, 0);
    const catName =
      categories.find((c) => c.id === product.categoryId)?.name ?? "General";
    categoryTotals.set(catName, (categoryTotals.get(catName) ?? 0) + qty);
  }
  const categoryMix = Array.from(categoryTotals.entries())
    .map(([label, qty]) => ({
      label,
      percent: totalUnits > 0 ? Math.round((qty / totalUnits) * 100) : 0,
    }))
    .slice(0, 4);

  const recentOrders = [...orders]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
    .map((order) => {
      const custName =
        customers.find((c) => c.id === order.customerId)?.name ??
        "Walk-in customer";
      return {
        orderNo: order.orderNo,
        customer: custName,
        status: (order.status === "COMPLETED" ? "FULFILLED" : "CONFIRMED") as
          | "CONFIRMED"
          | "FULFILLED",
        amount: `ETB ${fromCents(toCents(order.total))}`,
      };
    });

  const todayIso = new Date().toISOString().slice(0, 10);
  const byBranch: OwnerDashboardBranchRow[] = activeBranches.map((branch) => {
    const branchOrders = allOrders.filter((o) => o.locationId === branch.id);
    const branchSalesPeriodCents = branchOrders.reduce(
      (acc, o) => acc + toCents(o.total),
      0,
    );
    const branchSalesTodayCents = branchOrders
      .filter((o) => o.createdAt.startsWith(todayIso))
      .reduce((acc, o) => acc + toCents(o.total), 0);
    const branchStock = allStockLevels.filter(
      (s) => s.locationId === branch.id,
    );
    const branchUnits = branchStock.reduce((acc, s) => acc + s.quantity, 0);
    const branchLowStock = products.filter((p) => {
      const qty = branchStock
        .filter((s) => s.productId === p.id)
        .reduce((acc, s) => acc + s.quantity, 0);
      return qty <= p.reorderPoint;
    }).length;

    return {
      branchId: branch.id,
      branchName: branch.name,
      salesToday: `ETB ${fromCents(branchSalesTodayCents)}`,
      salesPeriod: `ETB ${fromCents(branchSalesPeriodCents)}`,
      unitsInStock: branchUnits,
      lowStockCount: branchLowStock,
    };
  });

  const lowStockAlertsEnabled =
    db.settingsByBusiness?.[bizId]?.lowStockAlertsEnabled ?? true;

  return {
    businessName: business?.name ?? "Your Business",
    policyStatus:
      business?.status === "ACTIVE" ? "Verified Business" : "Pending Review",
    avgVerificationTime: `${products.length} active SKUs`,
    stockGrowth: `${orders.length} orders`,
    stats: [
      {
        id: "stock-value",
        label: "Stock Value (Cost)",
        value: `ETB ${fromCents(stockValueCents)}`,
        subtitle: `${totalUnits} total units on hand`,
        tone: "success",
        href: "/products",
      },
      {
        id: "sales-total",
        label: "Total Sales",
        value: `ETB ${fromCents(totalSalesCents)}`,
        subtitle: `${orders.length} recorded orders`,
        tone: "neutral",
        href: "/orders",
      },
      ...(lowStockAlertsEnabled
        ? [
            {
              id: "low-stock",
              label: "Low / Out of Stock",
              value: String(attentionItems.length),
              unit: "items",
              subtitle:
                attentionItems.length === 0
                  ? "All active products healthy"
                  : "At or below reorder point",
              tone: (attentionItems.length > 0 ? "warning" : "success") as
                | "warning"
                | "success",
              href: "/products",
            },
          ]
        : []),
      {
        id: "customers",
        label: "Customers",
        value: String(customers.length),
        subtitle: "Registered business customers",
        tone: "neutral",
        href: "/customers",
      },
    ],
    throughput,
    attentionItems,
    categories: categoryMix,
    recentOrders,
    byBranch,
  };
}

// ---- Business Profile, Stock Settings & Account -------------------------
export interface BusinessProfileData {
  name: string;
  phone: string;
  address: string;
  ownerName: string;
  ownerEmail: string;
}

const DEFAULT_STOCK_SETTINGS: TempBusinessSettings = {
  defaultReorderPoint: 10,
  defaultUnit: "Pieces (Pcs)",
  lowStockAlertsEnabled: true,
  restockSettings: {
    lowStockThreshold: 10,
    defaultReorderQty: 25,
    defaultUnit: "Pieces (Pcs)",
    leadTimeBufferDays: 3,
    notifyLowStock: true,
    notifyOutOfStock: true,
    autoGenerateDraftPO: false,
    notifyChannel: "BOTH",
  },
  holidays: [],
};

export async function getTempBusinessProfile(
  businessId?: string | null,
): Promise<BusinessProfileData> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const business = db.businesses.find((b) => b.id === bizId);
  const owner = db.users.find(
    (u) => u.businessId === bizId && u.role === "BUSINESS_ADMIN",
  );
  return {
    name: business?.name ?? "",
    phone: business?.phone ?? "",
    address: business?.address ?? "",
    ownerName: owner?.name ?? "",
    ownerEmail: owner?.email ?? "",
  };
}

export async function updateTempBusinessProfile(
  input: { name: string; phone?: string; address?: string },
  businessId?: string | null,
): Promise<BusinessProfileData> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw createTempApiError("VALIDATION_FAILED", "Business name is required.");
  }

  const updatedBusinesses = db.businesses.map((b) =>
    b.id === bizId
      ? {
          ...b,
          name: trimmedName,
          phone: input.phone?.trim() ?? "",
          address: input.address?.trim() ?? "",
        }
      : b,
  );
  writeTempDatabase({ ...db, businesses: updatedBusinesses });
  refreshTempSessionCookie();
  return getTempBusinessProfile(bizId);
}

export async function getTempStockSettings(
  businessId?: string | null,
): Promise<TempBusinessSettings> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  return db.settingsByBusiness?.[bizId] ?? DEFAULT_STOCK_SETTINGS;
}

export async function updateTempStockSettings(
  input: Partial<TempBusinessSettings>,
  businessId?: string | null,
): Promise<TempBusinessSettings> {
  await tempDelay();
  const bizId = requireBusinessId(businessId);
  const db = readTempDatabase();
  const current = db.settingsByBusiness?.[bizId] ?? DEFAULT_STOCK_SETTINGS;
  const next: TempBusinessSettings = {
    ...current,
    ...input,
  };
  writeTempDatabase({
    ...db,
    settingsByBusiness: {
      ...(db.settingsByBusiness ?? {}),
      [bizId]: next,
    },
  });
  return next;
}

export async function changeTempOwnerPassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  await tempDelay();
  const session = getActiveTempSession();
  if (!session) throw createTempApiError("UNAUTHENTICATED");
  const db = readTempDatabase();
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) throw createTempApiError("UNAUTHENTICATED");

  const valid = await verifyStoredPassword(
    input.currentPassword,
    user.passwordHash,
    user.password,
  );
  if (!valid) {
    throw createTempApiError(
      "VALIDATION_FAILED",
      "Current password is incorrect.",
    );
  }

  const nextHash = await hashStaffPassword(input.newPassword);
  writeTempDatabase({
    ...db,
    users: db.users.map((u) =>
      u.id === user.id ? { ...u, password: undefined, passwordHash: nextHash } : u,
    ),
  });
}

// ---- Admin Chat ----------------------------------------------------------
export async function listTempChatThreads(): Promise<AdminChatThread[]> {
  await tempDelay();
  return readTempDatabase().chatThreads;
}
