import type {
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  Supplier,
} from "@/types/commerce";

export interface BackendSupplierDTO {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  deliveryTimeDays?: number;
  leadTimeDays?: number;
}

export interface BackendPurchaseOrderItemDTO {
  id: string;
  productId: string;
  productSku: string;
  productName: string;
  quantityOrdered: number;
  quantityReceived: number;
  unitCost: string;
  lineTotal: string;
}

export interface BackendPurchaseOrderDTO {
  id: string;
  poNumber?: string;
  poNo?: string;
  supplierId: string;
  supplierName?: string;
  locationId: string | null;
  locationName?: string | null;
  status: PurchaseOrderStatus;
  expectedDate?: string | null;
  expectedAt?: string | null;
  issuedAt?: string | null;
  receivedAt?: string | null;
  createdByName?: string | null;
  total?: string;
  items: BackendPurchaseOrderItemDTO[];
}

export function mapSupplierDto(dto: BackendSupplierDTO): Supplier {
  return {
    id: dto.id,
    name: dto.name,
    phone: dto.phone,
    leadTimeDays: Number(dto.leadTimeDays ?? dto.deliveryTimeDays ?? 0),
  };
}

export function toCreateSupplierPayload(input: {
  name: string;
  phone?: string;
  leadTimeDays?: number;
}) {
  return {
    name: input.name.trim(),
    phone: (input.phone ?? "").trim(),
    ...(input.leadTimeDays !== undefined
      ? { leadTimeDays: Number(input.leadTimeDays) }
      : {}),
  };
}

function mapPurchaseOrderItemDto(
  dto: BackendPurchaseOrderItemDTO,
): PurchaseOrderItem {
  return {
    id: dto.id,
    productId: dto.productId,
    name: dto.productName,
    sku: dto.productSku,
    categoryId: null,
    unit: "pcs",
    price: String(dto.unitCost),
    unitCost: String(dto.unitCost),
    reorderPoint: 0,
    quantityOrdered: Number(dto.quantityOrdered ?? 0),
    quantityReceived: Number(dto.quantityReceived ?? 0),
  };
}

export function mapPurchaseOrderDto(
  dto: BackendPurchaseOrderDTO,
): PurchaseOrder {
  const rawExpected = dto.expectedAt ?? dto.expectedDate ?? undefined;
  return {
    id: dto.id,
    poNo: dto.poNo ?? dto.poNumber ?? dto.id,
    supplierId: dto.supplierId,
    supplierName: dto.supplierName,
    locationId: dto.locationId ?? "",
    status: dto.status,
    expectedAt: rawExpected ?? undefined,
    issuedAt: dto.issuedAt ?? undefined,
    receivedAt: dto.receivedAt ?? undefined,
    createdBy: dto.createdByName ?? undefined,
    total: dto.total !== undefined ? String(dto.total) : undefined,
    items: Array.isArray(dto.items)
      ? dto.items.map(mapPurchaseOrderItemDto)
      : [],
  };
}

export function toCreatePurchaseOrderPayload(input: {
  supplierId: string;
  locationId?: string | null;
  expectedAt?: string | null;
  items: { productId: string; quantity: number; unitCost: string }[];
}) {
  const expectedDate = input.expectedAt?.trim()
    ? new Date(input.expectedAt.trim()).toISOString()
    : undefined;
  return {
    supplierId: input.supplierId,
    ...(input.locationId ? { locationId: input.locationId } : {}),
    ...(expectedDate ? { expectedDate } : {}),
    items: input.items,
  };
}
