"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NewSalePayload } from "@/components/orders/NewSaleForm";
import { apiClient } from "@/lib/api/client";
import { useMockArea } from "@/lib/api/flags";
import {
  mapOrderDto,
  toCreateOrderPayload,
  type BackendOrderDTO,
} from "@/lib/api/mappers/commerce";
import { fetchAllPages } from "@/lib/api/pagination";
import { queryKeys } from "@/lib/query-keys";
import {
  cancelTempOrder,
  confirmTempSale,
  listTempOrders,
  markTempOrderComplete,
} from "@/lib/temp-store/store-api";
import type { SalesOrder } from "@/types/commerce";

export function useOrders() {
  const isMockOrders = useMockArea("ORDERS");

  return useQuery<SalesOrder[]>({
    queryKey: queryKeys.orders,
    queryFn: async () => {
      if (isMockOrders) return listTempOrders();
      const dtos = await fetchAllPages<BackendOrderDTO>((page, pageSize) =>
        apiClient.get(`/orders?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapOrderDto);
    },
  });
}

export function useConfirmSale() {
  const queryClient = useQueryClient();
  const isMockOrders = useMockArea("ORDERS");

  return useMutation({
    mutationFn: async (payload: NewSalePayload) => {
      if (isMockOrders) return confirmTempSale(payload);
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
  const isMockOrders = useMockArea("ORDERS");

  return useMutation({
    mutationFn: async (orderId: string) => {
      if (isMockOrders) return markTempOrderComplete(orderId);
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
  const isMockOrders = useMockArea("ORDERS");

  return useMutation({
    mutationFn: async (orderId: string) => {
      if (isMockOrders) return cancelTempOrder(orderId);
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
