import { z } from 'zod';

export const productIdParamsSchema = z.object({
  productId: z.string().min(1),
});

export const dismissSuggestionSchema = z.object({
  reason: z.string().trim().min(1, 'Dismissal reason is required').max(300),
});

export const approveSuggestionSchema = z.object({
  supplierId: z.string().min(1, 'Supplier is required'),
  locationId: z.string().min(1).optional(),
  quantity: z.coerce.number().int().positive('Quantity must be at least 1').optional(),
});

export type DismissSuggestionInput = z.infer<typeof dismissSuggestionSchema>;
export type ApproveSuggestionInput = z.infer<typeof approveSuggestionSchema>;

export interface ExistingDraftPoDTO {
  id: string;
  poNumber: string;
  poNo: string;
}

/** The forecast for one product, with every figure behind the recommendation. */
export interface RestockForecastDTO {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  costPrice: string;
  /** The point in force: typed on the product (MANUAL) or calculated (AUTO). */
  reorderPoint: number;
  reorderMode: 'MANUAL' | 'AUTO';
  /** Units held against uneven sales; part of the point in AUTO mode. */
  safetyStock: number;
  onHand: number;
  onOrder: number;
  leadTimeDays: number;
  reviewPeriodDays: number;
  /** First confirmed or completed sale of this product; null if never sold. */
  firstSaleAt: string | null;
  /** Units sold inside the averaging window. */
  unitsSold: number;
  /** Days averaged over: daysOfHistory, capped at 56. */
  windowDays: number;
  /** unitsSold / windowDays; 0 when insufficientHistory. */
  avgDailySales: number;
  /** avgDailySales * (leadTimeDays + reviewPeriodDays). */
  forecastDemand: number;
  /** Days since firstSaleAt. */
  daysOfHistory: number;
  insufficientHistory: boolean;
  suggestedQty: number;
  /** True when suggestedQty > 0 or stock is at or below the reorder point. */
  needsAttention: boolean;
  reason: string;
  existingDraftPo: ExistingDraftPoDTO | null;
}

export interface RestockSuggestionDTO extends RestockForecastDTO {
  status: 'OPEN';
}

export interface RestockRunDTO {
  id: string;
  trigger: 'NIGHTLY' | 'ON_DEMAND';
  createdAt: string;
  productsEvaluated: number;
  recommendedCount: number;
  insufficientHistoryCount: number;
  /** Every active, non-dismissed product, including those flagged for short history. */
  items: RestockForecastDTO[];
}

export interface RestockDismissalDTO {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  reason: string;
  dismissedBy: string;
  dismissedByName: string;
  dismissedAt: string;
}

export interface RestockDismissalsResponseDTO {
  items: RestockDismissalDTO[];
}

export interface RestockSuggestionsResponseDTO {
  items: RestockSuggestionDTO[];
  reviewPeriodDays: number;
  daysOfHistory: number;
  insufficientHistory: boolean;
  dismissedCount: number;
}
