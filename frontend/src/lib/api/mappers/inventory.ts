import type {
  Category,
  MovementType,
  Product,
  StockLevel,
  StockMovement,
} from "@/types/inventory";
import type { Location, LocationType } from "@/types/platform";
import type { TempBusinessSettings } from "@/lib/temp-store/storage";

export interface BackendCategoryDTO {
  id: string;
  name: string;
}

export interface BackendProductStockByLocationDTO {
  locationId: string;
  locationName: string;
  locationType: string;
  quantity: number;
}

export interface BackendProductDTO {
  id: string;
  sku: string;
  name: string;
  categoryId: string | null;
  categoryName: string | null;
  unit: string;
  price: string;
  costPrice: string;
  reorderPoint: number;
  leadTimeDays?: number;
  deliveryTimeDays?: number;
  isActive: boolean;
  imageUrl?: string | null;
  totalQuantity?: number;
  lowStock?: boolean;
  stockByLocation?: BackendProductStockByLocationDTO[];
}

export interface BackendStockLocationDTO {
  locationId: string;
  locationName: string;
  locationType: string;
  quantity: number;
}

export interface BackendStockItemDTO {
  productId: string;
  sku: string;
  name: string;
  totalQuantity: number;
  locations: BackendStockLocationDTO[];
}

export interface BackendStockMovementDTO {
  id: string;
  productId: string;
  productSku?: string;
  productName?: string;
  locationId: string;
  locationName?: string;
  type: MovementType;
  quantity: number;
  note?: string | null;
  userId?: string;
  userName?: string;
  createdAt: string;
}

export interface BackendLocationDTO {
  id: string;
  name: string;
  type: LocationType;
  address?: string | null;
  phone?: string | null;
  isActive?: boolean;
}

export function mapCategoryDto(dto: BackendCategoryDTO): Category {
  return {
    id: dto.id,
    name: dto.name,
  };
}

export function mapProductDto(dto: BackendProductDTO): Product {
  return {
    id: dto.id,
    categoryId: dto.categoryId ?? null,
    sku: dto.sku,
    name: dto.name,
    unit: dto.unit,
    price: String(dto.price),
    costPrice: String(dto.costPrice),
    reorderPoint: Number(dto.reorderPoint ?? 0),
    leadTimeDays: Number(dto.leadTimeDays ?? dto.deliveryTimeDays ?? 0),
    isActive: dto.isActive !== false,
    imageUrl: dto.imageUrl ?? undefined,
  };
}

export function flattenStockItems(items: BackendStockItemDTO[]): StockLevel[] {
  const levels: StockLevel[] = [];
  for (const item of items) {
    if (!Array.isArray(item.locations)) continue;
    for (const loc of item.locations) {
      levels.push({
        productId: item.productId,
        locationId: loc.locationId,
        quantity: Number(loc.quantity ?? 0),
      });
    }
  }
  return levels;
}

export function mapStockMovementDto(
  dto: BackendStockMovementDTO,
): StockMovement {
  return {
    id: dto.id,
    productId: dto.productId,
    locationId: dto.locationId,
    type: dto.type,
    quantity: Number(dto.quantity ?? 0),
    note: dto.note ?? undefined,
    createdAt: dto.createdAt,
  };
}

export function mapLocationDto(dto: BackendLocationDTO): Location {
  return {
    id: dto.id,
    name: dto.name,
    type: dto.type,
    address: dto.address ?? undefined,
    phone: dto.phone ?? undefined,
    isActive: dto.isActive !== false,
  };
}

export interface ProductPayloadInput {
  categoryId: string | null;
  sku: string;
  name: string;
  unit: string;
  price: string;
  costPrice: string;
  reorderPoint: number;
  leadTimeDays: number;
  imageUrl?: string;
  openingStock?: number;
  openingLocationId?: string | null;
}

export function toCreateProductPayload(input: ProductPayloadInput) {
  const imageUrl = input.imageUrl?.trim();
  const openingLocationId = input.openingLocationId?.trim();
  const hasOpeningStock =
    typeof input.openingStock === "number" &&
    Number.isFinite(input.openingStock) &&
    input.openingStock > 0;

  return {
    sku: input.sku.trim(),
    name: input.name.trim(),
    categoryId: input.categoryId ? input.categoryId : null,
    unit: input.unit.trim(),
    price: input.price.trim(),
    costPrice: input.costPrice.trim(),
    reorderPoint: Number(input.reorderPoint ?? 0),
    leadTimeDays: Number(input.leadTimeDays ?? 0),
    ...(imageUrl ? { imageUrl } : {}),
    ...(hasOpeningStock ? { openingStock: input.openingStock } : {}),
    ...(hasOpeningStock && openingLocationId ? { openingLocationId } : {}),
  };
}

export function toUpdateProductPayload(input: ProductPayloadInput) {
  const imageUrl = input.imageUrl?.trim();
  return {
    sku: input.sku.trim(),
    name: input.name.trim(),
    categoryId: input.categoryId ? input.categoryId : null,
    unit: input.unit.trim(),
    price: input.price.trim(),
    costPrice: input.costPrice.trim(),
    reorderPoint: Number(input.reorderPoint ?? 0),
    leadTimeDays: Number(input.leadTimeDays ?? 0),
    imageUrl: imageUrl ? imageUrl : null,
  };
}

export function toCreateLocationPayload(input: Omit<Location, "id">) {
  const address = input.address?.trim();
  const phone = input.phone?.trim();
  return {
    name: input.name.trim(),
    type: input.type,
    ...(address ? { address } : {}),
    ...(phone ? { phone } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  };
}

export function toUpdateLocationPayload(
  input: Partial<Omit<Location, "id">>,
) {
  return {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.address !== undefined
      ? { address: input.address?.trim() ? input.address.trim() : null }
      : {}),
    ...(input.phone !== undefined
      ? { phone: input.phone?.trim() ? input.phone.trim() : null }
      : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  };
}

export function mapInventorySettingsDto(
  dto: Partial<TempBusinessSettings>,
): TempBusinessSettings {
  return {
    defaultReorderPoint: Number(dto.defaultReorderPoint ?? 10),
    defaultUnit: dto.defaultUnit ?? "Pieces (Pcs)",
    lowStockAlertsEnabled: dto.lowStockAlertsEnabled ?? true,
    restockSettings: {
      lowStockThreshold: Number(dto.restockSettings?.lowStockThreshold ?? 10),
      defaultReorderQty: Number(dto.restockSettings?.defaultReorderQty ?? 25),
      defaultUnit: dto.restockSettings?.defaultUnit ?? "Pieces (Pcs)",
      leadTimeBufferDays: Number(dto.restockSettings?.leadTimeBufferDays ?? 3),
      notifyLowStock: dto.restockSettings?.notifyLowStock ?? true,
      notifyOutOfStock: dto.restockSettings?.notifyOutOfStock ?? true,
      autoGenerateDraftPO: dto.restockSettings?.autoGenerateDraftPO ?? false,
      notifyChannel: dto.restockSettings?.notifyChannel ?? "BOTH",
    },
    holidays: Array.isArray(dto.holidays) ? dto.holidays : [],
  };
}
