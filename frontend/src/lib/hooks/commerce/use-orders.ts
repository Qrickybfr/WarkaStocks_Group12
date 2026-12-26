"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NewSalePayload } from "@/components/orders/NewSaleForm";
import { apiClient } from "@/lib/api/client";
import {
  mapOrderDto,
  toCreateOrderPayload,
  type BackendOrderDTO,
} from "@/lib/api/mappers/commerce";
import { fetchAllPages } from "@/lib/api/pagination";
import { queryKeys } from "@/lib/query-keys";
import type { SalesOrder } from "@/types/commerce";

export function useOrders() {
  return useQuery<SalesOrder[]>({
    queryKey: queryKeys.orders,
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendOrderDTO>((page, pageSize) =>
        apiClient.get(`/orders?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapOrderDto);
    },
  });
}

export function useConfirmSale() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: NewSalePayload) => {
      const dto = await apiClient.post<BackendOrderDTO>(
        "/orders",
        toCreateOrderPayload(payload),
        {
          headers: {
            "Idempotency-Key": payload.idempotencyKey,
          },
          suppressErrorToast: true,
        },
      );
      return mapOrderDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stockMovements() }),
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
    mutationFn: async (orderId: string) => {
      const dto = await apiClient.post<BackendOrderDTO>(
        `/orders/${orderId}/complete`,
        undefined,
        { suppressErrorToast: true },
      );
      return mapOrderDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}

export function useCancelOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderId: string) => {
      const dto = await apiClient.post<BackendOrderDTO>(
        `/orders/${orderId}/cancel`,
        undefined,
        { suppressErrorToast: true },
      );
      return mapOrderDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.orders }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stockMovements() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}
