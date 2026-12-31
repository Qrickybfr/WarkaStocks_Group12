"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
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

/** Orders move stock and money, so everything built on them is refreshed. */
async function refreshAfterOrderChange(queryClient: QueryClient) {
  await Promise.all(
    [
      queryKeys.orders,
      queryKeys.stock,
      queryKeys.products,
      queryKeys.dashboard,
      queryKeys.reports,
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

export function useOrders(options?: { enabled?: boolean }) {
  return useQuery<SalesOrder[]>({
    queryKey: queryKeys.orders,
    enabled: options?.enabled ?? true,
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
    onSuccess: () => refreshAfterOrderChange(queryClient),
  });
}

export function useUpdateOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      orderId,
      payload,
    }: {
      orderId: string;
      payload: Pick<NewSalePayload, "locationId" | "customerId" | "items">;
    }) => {
      const dto = await apiClient.patch<BackendOrderDTO>(
        `/orders/${orderId}`,
        {
          locationId: payload.locationId,
          customerId: payload.customerId,
          items: payload.items,
        },
        { suppressErrorToast: true },
      );
      return mapOrderDto(dto);
    },
    onSuccess: () => refreshAfterOrderChange(queryClient),
  });
}

function useOrderAction(action: "confirm" | "complete" | "cancel") {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (orderId: string) => {
      const dto = await apiClient.post<BackendOrderDTO>(
        `/orders/${orderId}/${action}`,
        undefined,
        { suppressErrorToast: true },
      );
      return mapOrderDto(dto);
    },
    onSuccess: () => refreshAfterOrderChange(queryClient),
  });
}

export const useConfirmOrder = () => useOrderAction("confirm");
export const useMarkOrderComplete = () => useOrderAction("complete");
export const useCancelOrder = () => useOrderAction("cancel");
