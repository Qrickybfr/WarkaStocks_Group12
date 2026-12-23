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

export type PurchaseOrderStatus = "PENDING" | "RECEIVED" | "CANCELLED";

export interface PurchaseOrderItem {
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
}

export interface PurchaseOrder {
  id: string;
  poNo: string;
  supplierId: string;
  locationId: string;
  status: PurchaseOrderStatus;
  expectedAt?: string;
  receivedAt?: string;
  items: PurchaseOrderItem[];
}
