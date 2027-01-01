"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { apiClient, idempotencyKey } from "@/lib/api/client";
import { queryKeys } from "@/lib/query-keys";

export const IMPORT_UNITS = ["pcs", "box", "pack", "set", "kg", "litre", "other"] as const;

export interface ExtractedRow {
  /** The name exactly as read from the photo. */
  rawName: string;
  sku: string | null;
  /** null when the number could not be read. */
  quantity: number | null;
  unit: string;
  /** Prices of one item. Missing in drafts made before prices were read. */
  costPrice?: string | null;
  sellingPrice?: string | null;
  /** The line records a sale, so it is not stock to add. */
  sold?: boolean;
  /** 0 to 1. */
  confidence: number;
  matchedProductId: string | null;
  matchedProductName: string | null;
}

export interface StockImport {
  id: string;
  status: "DRAFT" | "CONFIRMED";
  createdAt: string;
  rows: ExtractedRow[];
}

export type ConfirmImportRow =
  | { action: "UPDATE"; productId: string; quantity: number }
  | {
      action: "CREATE";
      name: string;
      sku: string;
      unit: string;
      price: string;
      costPrice: string;
      quantity: number;
    };

export interface ConfirmImportPayload {
  importId?: string;
  locationId: string;
  rows: ConfirmImportRow[];
}

export interface ConfirmImportResult {
  id: string;
  createdProducts: number;
  updatedProducts: number;
  unitsAdded: number;
}

/** Sends the photo and returns the rows read from it. Nothing is saved to stock. */
export function useExtractImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (photo: File) =>
      apiClient.post<StockImport>("/ai/import/extract", photo, {
        headers: { "Content-Type": photo.type },
        suppressErrorToast: true,
      }),
    onSuccess: (draft) => {
      queryClient.setQueryData(queryKeys.importJob(draft.id), draft);
    },
  });
}

export function useStockImport(id: string | null) {
  return useQuery<StockImport>({
    queryKey: queryKeys.importJob(id ?? "manual"),
    queryFn: () =>
      apiClient.get<StockImport>(`/ai/import/${encodeURIComponent(id ?? "")}`),
    enabled: id !== null,
    staleTime: Infinity,
  });
}

export function useConfirmImport(onSaved: () => void) {
  const queryClient = useQueryClient();
  // Sending the same rows again reuses the key, so a retry never adds stock twice.
  const lastSent = useRef<{ body: string; key: string } | null>(null);

  return useMutation({
    mutationFn: (payload: ConfirmImportPayload) => {
      const body = JSON.stringify(payload);
      if (lastSent.current?.body !== body) {
        lastSent.current = { body, key: idempotencyKey() };
      }
      return apiClient.post<ConfirmImportResult>("/ai/import/confirm", payload, {
        headers: { "Idempotency-Key": lastSent.current.key },
        suppressErrorToast: true,
      });
    },
    onSuccess: () => {
      onSaved();
      return Promise.all(
        [queryKeys.products, queryKeys.stock, queryKeys.dashboard, queryKeys.reports, queryKeys.import].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}
