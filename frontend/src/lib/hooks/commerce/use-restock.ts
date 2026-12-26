"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { queryKeys } from "@/lib/query-keys";

export interface ExistingDraftPo {
  id: string;
  poNumber: string;
  poNo: string;
}

export interface RestockSuggestionItem {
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
  status: "OPEN";
  existingDraftPo?: ExistingDraftPo | null;
}

export interface RestockSuggestionsResponse {
  items: RestockSuggestionItem[];
  reviewPeriodDays: number;
  daysOfHistory: number;
  insufficientHistory: boolean;
  dismissedCount: number;
}

export interface RestockDismissalItem {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  reason: string;
  dismissedBy: string;
  dismissedByName: string;
  dismissedAt: string;
}

export interface RestockDismissalsResponse {
  items: RestockDismissalItem[];
}

export const RESTOCK_QUERY_KEY = ["restock", "suggestions"] as const;
export const RESTOCK_DISMISSALS_QUERY_KEY = ["restock", "dismissals"] as const;

export function useRestockSuggestions() {
  return useQuery<RestockSuggestionsResponse>({
    queryKey: RESTOCK_QUERY_KEY,
    queryFn: () =>
      apiClient.get<RestockSuggestionsResponse>("/restock/suggestions"),
  });
}

export function useDismissedRestockSuggestions(enabled = true) {
  return useQuery<RestockDismissalsResponse>({
    queryKey: RESTOCK_DISMISSALS_QUERY_KEY,
    queryFn: () =>
      apiClient.get<RestockDismissalsResponse>("/restock/dismissals"),
    enabled,
  });
}

export function useDismissRestockSuggestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { productId: string; reason: string }) =>
      apiClient.post(`/restock/suggestions/${encodeURIComponent(input.productId)}/dismiss`, {
        reason: input.reason.trim(),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RESTOCK_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: RESTOCK_DISMISSALS_QUERY_KEY }),
      ]);
    },
  });
}

export function useRestoreRestockSuggestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { productId: string }) =>
      apiClient.delete<{ productId: string; restored: boolean }>(
        `/restock/suggestions/${encodeURIComponent(input.productId)}/dismiss`,
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RESTOCK_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: RESTOCK_DISMISSALS_QUERY_KEY }),
      ]);
    },
  });
}

export function useApproveRestockSuggestion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      productId: string;
      supplierId: string;
      locationId?: string | null;
      quantity?: number;
    }) =>
      apiClient.post<{ id: string; poNo: string; poNumber: string; status: string }>(
        `/restock/suggestions/${encodeURIComponent(input.productId)}/approve`,
        {
          supplierId: input.supplierId,
          ...(input.locationId ? { locationId: input.locationId } : {}),
          ...(input.quantity && input.quantity > 0
            ? { quantity: input.quantity }
            : {}),
        },
        { suppressErrorToast: true },
      ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: RESTOCK_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });
}
