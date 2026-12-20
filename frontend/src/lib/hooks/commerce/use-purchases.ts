"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NewPurchasePayload } from "@/components/purchases/NewPurchaseForm";
import type { ReceiveGoodsPayload } from "@/components/purchases/ReceiveGoodsForm";
import { queryKeys } from "@/lib/query-keys";
import {
  cancelTempPurchaseOrder,
  createTempPurchaseDraft,
  issueTempPurchaseOrder,
  listTempPurchaseOrders,
  listTempSuppliers,
  receiveTempPurchaseOrder,
} from "@/lib/temp-store/store-api";
import type { PurchaseOrder, Supplier } from "@/types/commerce";

export function usePurchaseOrders() {
  return useQuery<PurchaseOrder[]>({
    queryKey: queryKeys.purchases,
    queryFn: () => listTempPurchaseOrders(),
  });
}

export function useSuppliers() {
  return useQuery<Supplier[]>({
    queryKey: queryKeys.suppliers,
    queryFn: () => listTempSuppliers(),
  });
}

export function useCreatePurchaseDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: NewPurchasePayload) =>
      createTempPurchaseDraft(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
        queryClient.invalidateQueries({ queryKey: queryKeys.suppliers }),
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
      ]);
    },
  });
}

export function useIssuePurchaseOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => issueTempPurchaseOrder(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });
}

export function useCancelPurchaseOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => cancelTempPurchaseOrder(id),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });
}

export function useReceivePurchaseOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: ReceiveGoodsPayload;
    }) => receiveTempPurchaseOrder(id, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

