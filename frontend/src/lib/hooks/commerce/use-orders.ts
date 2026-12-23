"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NewSalePayload } from "@/components/orders/NewSaleForm";
import { queryKeys } from "@/lib/query-keys";
import {
  confirmTempSale,
  listTempOrders,
  markTempOrderComplete,
} from "@/lib/temp-store/store-api";
import type { SalesOrder } from "@/types/commerce";

export function useOrders() {
  return useQuery<SalesOrder[]>({
    queryKey: queryKeys.orders,
    queryFn: () => listTempOrders(),
  });
}

export function useConfirmSale() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: NewSalePayload) => confirmTempSale(payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useMarkOrderComplete() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (orderId: string) => markTempOrderComplete(orderId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

