export interface Customer {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
}

export type OrderStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

export interface SalesOrderItem {
  productId: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface SalesOrder {
  id: string;
  orderNo: string;
  customerId: string | null;
  locationId: string;
  status: OrderStatus;
  total: string;
  items: SalesOrderItem[];
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  phone?: string;
  leadTimeDays: number;
}

export type PurchaseOrderStatus =
  | "DRAFT"
  | "ISSUED"
  | "PENDING"
  | "PARTIALLY_RECEIVED"
  | "RECEIVED"
  | "CANCELLED";

export interface PurchaseOrderItem {
  id?: string;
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
  quantityReceived?: number;
}

export interface PurchaseOrder {
  id: string;
  poNo: string;
  supplierId: string;
  supplierName?: string;
  locationId: string;
  status: PurchaseOrderStatus;
  expectedAt?: string;
  receivedAt?: string;
  total?: string;
  items: PurchaseOrderItem[];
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
