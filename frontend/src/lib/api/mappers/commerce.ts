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
  customerId: string | null;
  createdAt: string;
  items: BackendOrderItemDTO[];
}

export function mapCustomerDto(dto: BackendCustomerDTO): Customer {
  return {
    id: dto.id,
    name: dto.name,
    phone: dto.phone,
    email: dto.email ?? undefined,
    address: dto.address ?? undefined,
  };
}

export function toCreateCustomerPayload(input: {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
}) {
  const email = input.email?.trim();
  const address = input.address?.trim();
  return {
    name: input.name.trim(),
    phone: (input.phone ?? "").trim(),
    ...(email ? { email } : {}),
    ...(address ? { address } : {}),
  };
}

export function toUpdateCustomerPayload(
  input: Partial<{
    name: string;
    phone?: string;
    email?: string;
    address?: string;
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
  };
}

function mapOrderItemDto(dto: BackendOrderItemDTO): SalesOrderItem {
  return {
    productId: dto.productId,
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
    locationId: dto.locationId ?? "",
    status: dto.status,
    total: String(dto.total),
    items: Array.isArray(dto.items) ? dto.items.map(mapOrderItemDto) : [],
    createdAt: dto.createdAt,
  };
}

export function toCreateOrderPayload(input: {
  locationId: string;
  customerId: string | null;
  items: { productId: string; quantity: number }[];
}) {
  return {
    locationId: input.locationId,
    ...(input.customerId ? { customerId: input.customerId } : {}),
    items: input.items,
  };
}
