export interface Customer {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
}

export type OrderStatus = "CONFIRMED" | "COMPLETE";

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
  | "PARTIALLY_RECEIVED"
  | "RECEIVED"
  | "CANCELLED";

export interface PurchaseOrderItem {
  productId: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: string;
}

export interface PurchaseOrder {
  id: string;
  poNo: string;
  supplierId: string;
  status: PurchaseOrderStatus;
  expectedAt?: string;
  items: PurchaseOrderItem[];
}
