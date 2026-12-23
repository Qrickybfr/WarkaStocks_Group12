export interface Category {
  id: string;
  name: string;
}

export interface Product {
  id: string;
  categoryId: string | null;
  sku: string;
  name: string;
  unit: string;
  price: string; // money is a string such as "1250.00"
  costPrice: string;
  reorderPoint: number;
  leadTimeDays: number;
  isActive: boolean;
  imageUrl?: string;
}

export interface StockLevel {
  productId: string;
  locationId: string;
  quantity: number;
}

export type MovementType =
  | "RECEIPT"
  | "OPENING_IMPORT"
  | "PURCHASE_RECEIPT"
  | "SALE"
  | "SALE_CANCEL"
  | "TRANSFER_OUT"
  | "TRANSFER_IN"
  | "ADJUSTMENT"
  | "DAMAGE";

export interface StockMovement {
  id: string;
  productId: string;
  locationId: string;
  type: MovementType;
  quantity: number; // signed: negative removes stock
  note?: string;
  createdAt: string;
}

export type ImportJobStatus =
  | "EXTRACTING"
  | "PENDING_REVIEW"
  | "CONFIRMED"
  | "REJECTED"
  | "FAILED";

export interface ImportItem {
  id: string;
  rawName: string;
  name: string;
  quantity: number | null;
  unit: string;
  matchedProductId: string | null;
  confidence: number; // 0 to 1, highlight rows under 0.7
  action: "UPDATE" | "CREATE";
  sku?: string;
  price?: string;
  costPrice?: string;
}

export type RecommendationStatus = "OPEN" | "APPROVED" | "DISMISSED";

export interface RestockRecommendation {
  id: string;
  productId: string;
  suggestedQty: number;
  reason: string;
  status: RecommendationStatus;
  poId?: string;
}


export interface StockTransfer {
  id: string;
  productId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: number;
  reason?: string;
  createdAt: string;
}

export interface StockAdjustment {
  id: string;
  productId: string;
  locationId: string;
  newQuantity: number;
  reason: string;
  type: "COUNT" | "DAMAGE";
  createdAt: string;
}
