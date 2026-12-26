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

export interface RestockSuggestionDTO {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  costPrice: string;
  reorderPoint: number;
  onHand: number;
  onOrder: number;
  leadTimeDays: number;
  reviewPeriodDays: number;
  avgDailySales: number;
  daysOfHistory: number;
  insufficientHistory: boolean;
  suggestedQty: number;
  reason: string;
  status: 'OPEN';
  existingDraftPo: ExistingDraftPoDTO | null;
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
