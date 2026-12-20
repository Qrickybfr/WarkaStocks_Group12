import type {
  Customer,
  PurchaseOrder,
  SalesOrder,
  Supplier,
} from "@/types/commerce";
import type { Product } from "@/types/inventory";
import type { Business, Location, User } from "@/types/platform";

let seq = 1;
const nextId = (prefix: string) => `${prefix}-${seq++}`;

export function resetFactorySeq() {
  seq = 1;
}

export function makeBusiness(overrides: Partial<Business> = {}): Business {
  const id = overrides.id ?? nextId("biz");
  return {
    id,
    name: `Business ${id}`,
    phone: "+251911000001",
    address: "Bole Road, Addis Ababa",
    status: "ACTIVE",
    createdAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

export function makeUser(overrides: Partial<User> = {}): User {
  const id = overrides.id ?? nextId("user");
  return {
    id,
    businessId: null,
    name: `User ${id}`,
    email: `${id}@warka.test`,
    role: "BUSINESS_ADMIN",
    isActive: true,
    locationId: null,
    createdAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

export function makeBranch(overrides: Partial<Location> = {}): Location {
  const id = overrides.id ?? nextId("loc");
  return {
    id,
    name: `Branch ${id}`,
    type: "SHOWROOM",
    isActive: true,
    ...overrides,
  };
}

export function makeProduct(overrides: Partial<Product> = {}): Product {
  const id = overrides.id ?? nextId("prod");
  return {
    id,
    categoryId: null,
    sku: `SKU-${id.toUpperCase()}`,
    name: `Product ${id}`,
    unit: "Piece",
    price: "100.00",
    costPrice: "60.00",
    reorderPoint: 5,
    leadTimeDays: 0,
    isActive: true,
    ...overrides,
  };
}

export function makeCustomer(overrides: Partial<Customer> = {}): Customer {
  const id = overrides.id ?? nextId("cust");
  return {
    id,
    name: `Customer ${id}`,
    phone: "+251911223344",
    ...overrides,
  };
}

export function makeSupplier(overrides: Partial<Supplier> = {}): Supplier {
  const id = overrides.id ?? nextId("sup");
  return {
    id,
    name: `Supplier ${id}`,
    leadTimeDays: 7,
    ...overrides,
  };
}

export function makeOrder(overrides: Partial<SalesOrder> = {}): SalesOrder {
  const id = overrides.id ?? nextId("ord");
  return {
    id,
    orderNo: "SO-0001",
    customerId: null,
    locationId: "loc-1",
    status: "CONFIRMED",
    total: "100.00",
    items: [],
    createdAt: "2026-12-10T10:00:00.000Z",
    ...overrides,
  };
}

export function makePurchaseOrder(
  overrides: Partial<PurchaseOrder> = {},
): PurchaseOrder {
  const id = overrides.id ?? nextId("po");
  return {
    id,
    poNo: "PO-0001",
    supplierId: "sup-1",
    locationId: "loc-1",
    status: "PENDING",
    expectedAt: "2026-12-20",
    items: [],
    ...overrides,
  };
}

