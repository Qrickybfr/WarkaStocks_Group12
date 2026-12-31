import type {
  Customer,
  OrderStatus,
  SalesOrder,
  SalesOrderItem,
} from "@/types/commerce";

export interface BackendCustomerDTO {
  id: string;
  name: string;
  phone: string;
  email?: string | null;
  address?: string | null;
  notes?: string | null;
  createdByName?: string | null;
}

export interface BackendOrderItemDTO {
  id?: string;
  productId: string;
  productSku?: string;
  productName?: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface BackendOrderDTO {
  id: string;
  orderNumber?: string;
  orderNo?: string;
  status: OrderStatus;
  total: string;
  locationId: string | null;
  locationName?: string | null;
  customerId: string | null;
  customer?: BackendCustomerDTO | null;
  createdByName?: string;
  createdAt: string;
  confirmedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  items: BackendOrderItemDTO[];
}

export function mapCustomerDto(dto: BackendCustomerDTO): Customer {
  return {
    id: dto.id,
    name: dto.name,
    phone: dto.phone,
    email: dto.email ?? undefined,
    address: dto.address ?? undefined,
    notes: dto.notes ?? undefined,
    capturedBy: dto.createdByName ?? undefined,
  };
}

export function toCreateCustomerPayload(input: {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}) {
  const email = input.email?.trim();
  const address = input.address?.trim();
  const notes = input.notes?.trim();
  return {
    name: input.name.trim(),
    phone: (input.phone ?? "").trim(),
    ...(email ? { email } : {}),
    ...(address ? { address } : {}),
    ...(notes ? { notes } : {}),
  };
}

export function toUpdateCustomerPayload(
  input: Partial<{
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
  }>,
) {
  return {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.phone !== undefined ? { phone: input.phone.trim() } : {}),
    ...(input.email !== undefined
      ? { email: input.email.trim() ? input.email.trim() : null }
      : {}),
    ...(input.address !== undefined
      ? { address: input.address.trim() ? input.address.trim() : null }
      : {}),
    ...(input.notes !== undefined
      ? { notes: input.notes.trim() ? input.notes.trim() : null }
      : {}),
  };
}

function mapOrderItemDto(dto: BackendOrderItemDTO): SalesOrderItem {
  return {
    productId: dto.productId,
    productName: dto.productName,
    quantity: Number(dto.quantity ?? 0),
    unitPrice: String(dto.unitPrice),
    lineTotal: String(dto.lineTotal),
  };
}

export function mapOrderDto(dto: BackendOrderDTO): SalesOrder {
  return {
    id: dto.id,
    orderNo: dto.orderNo ?? dto.orderNumber ?? dto.id,
    customerId: dto.customerId ?? null,
    customer: dto.customer ? mapCustomerDto(dto.customer) : null,
    locationId: dto.locationId ?? "",
    branchName: dto.locationName ?? undefined,
    soldBy: dto.createdByName,
    status: dto.status,
    total: String(dto.total),
    items: Array.isArray(dto.items) ? dto.items.map(mapOrderItemDto) : [],
    createdAt: dto.createdAt,
    confirmedAt: dto.confirmedAt ?? undefined,
    completedAt: dto.completedAt ?? undefined,
    cancelledAt: dto.cancelledAt ?? undefined,
  };
}

export function toCreateOrderPayload(input: {
  locationId: string;
  customerId: string | null;
  status?: "PENDING" | "CONFIRMED";
  items: { productId: string; quantity: number }[];
}) {
  return {
    locationId: input.locationId,
    ...(input.customerId ? { customerId: input.customerId } : {}),
    ...(input.status ? { status: input.status } : {}),
    items: input.items,
  };
}
