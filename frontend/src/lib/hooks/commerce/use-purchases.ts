"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, idempotencyKey as newIdempotencyKey } from "@/lib/api/client";
import {
  mapPurchaseOrderDto,
  mapSupplierDto,
  toCreatePurchaseOrderPayload,
  toCreateSupplierPayload,
  type BackendPurchaseOrderDTO,
  type BackendSupplierDTO,
} from "@/lib/api/mappers/purchases";
import { fetchAllPages } from "@/lib/api/pagination";
import { queryKeys } from "@/lib/query-keys";
import type {
  CreatePurchaseOrderInput,
  PurchaseOrder,
  Supplier,
} from "@/types/commerce";

export interface ReceivePurchaseOrderInput {
  id: string;
  idempotencyKey: string;
  locationId?: string;
  items?: {
    itemId: string;
    quantity: number;
    damagedQuantity: number;
    extraQuantity: number;
  }[];
  note?: string;
}

export function usePurchaseOrders(options?: { enabled?: boolean }) {
  return useQuery<PurchaseOrder[]>({
    queryKey: queryKeys.purchases,
    enabled: options?.enabled ?? true,
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendPurchaseOrderDTO>(
        (page, pageSize) =>
          apiClient.get(`/purchase-orders?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapPurchaseOrderDto);
    },
    staleTime: 0,
    refetchOnMount: "always",
  });
}

export interface PurchaseDelivery {
  id: string;
  receivedAt: string;
  receivedByName: string;
  note: string | null;
  items: {
    itemId: string;
    productName: string;
    quantity: number;
    damagedQuantity: number;
    extraQuantity: number;
  }[];
}

/** Refreshed with the orders: the key starts with `queryKeys.purchases`. */
export function usePurchaseDeliveries(orderId: string) {
  return useQuery<PurchaseDelivery[]>({
    queryKey: [...queryKeys.purchases, orderId, "deliveries"],
    queryFn: async () => {
      const res = await apiClient.get<{ items: PurchaseDelivery[] }>(
        `/purchase-orders/${orderId}/deliveries`,
      );
      return res.items;
    },
  });
}

export function useSuppliers(options?: { enabled?: boolean; q?: string }) {
  const enabled = options?.enabled ?? true;
  const trimmedQ = options?.q?.trim() ?? "";

  return useQuery<Supplier[]>({
    queryKey: trimmedQ
      ? [...queryKeys.suppliers, trimmedQ]
      : queryKeys.suppliers,
    enabled,
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendSupplierDTO>((page, pageSize) => {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });
        if (trimmedQ) params.set("q", trimmedQ);
        return apiClient.get(`/suppliers?${params.toString()}`);
      });
      return dtos.map(mapSupplierDto);
    },
  });
}

export function useCreateSupplier() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      name: string;
      phone?: string;
      leadTimeDays: number;
    }) => {
      const dto = await apiClient.post<BackendSupplierDTO>(
        "/suppliers",
        toCreateSupplierPayload(input),
        { suppressErrorToast: true },
      );
      return mapSupplierDto(dto);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.suppliers });
    },
  });
}

function toOrderBody(payload: CreatePurchaseOrderInput) {
  if (!payload.supplierId) {
    throw new Error("Supplier ID is required.");
  }
  return toCreatePurchaseOrderPayload({
    supplierId: payload.supplierId,
    locationId: payload.locationId,
    expectedAt: payload.expectedAt,
    items: payload.items.map((item) => {
      if (!item.productId) {
        throw new Error(`Product ID is missing for ${item.name}.`);
      }
      return {
        productId: item.productId,
        quantity: item.quantityOrdered,
        unitCost: item.unitCost,
      };
    }),
  });
}

/** Creates a draft, or replaces the contents of the draft given by `draftId`. */
export function useSavePurchaseOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      draftId,
      payload,
    }: {
      draftId: string | null;
      payload: CreatePurchaseOrderInput;
    }) => {
      const body = toOrderBody(payload);
      const options = { suppressErrorToast: true };
      const dto = draftId
        ? await apiClient.patch<BackendPurchaseOrderDTO>(
            `/purchase-orders/${draftId}`,
            { ...body, expectedDate: body.expectedDate ?? null },
            options,
          )
        : await apiClient.post<BackendPurchaseOrderDTO>(
            "/purchase-orders",
            body,
            options,
          );
      return mapPurchaseOrderDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
        queryClient.invalidateQueries({ queryKey: queryKeys.suppliers }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });
}

export function useIssuePurchaseOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const dto = await apiClient.post<BackendPurchaseOrderDTO>(
        `/purchase-orders/${id}/issue`,
        undefined,
        { suppressErrorToast: true },
      );
      return mapPurchaseOrderDto(dto);
    },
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
    mutationFn: async (id: string) => {
      const dto = await apiClient.post<BackendPurchaseOrderDTO>(
        `/purchase-orders/${id}/cancel`,
        undefined,
        { suppressErrorToast: true },
      );
      return mapPurchaseOrderDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
        queryClient.invalidateQueries({ queryKey: queryKeys.suppliers }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      ]);
    },
  });
}

export function useReceivePurchaseOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: ReceivePurchaseOrderInput) => {
      const dto = await apiClient.post<BackendPurchaseOrderDTO>(
        `/purchase-orders/${input.id}/receive`,
        {
          ...(input.locationId ? { locationId: input.locationId } : {}),
          items: input.items ?? [],
          ...(input.note ? { note: input.note } : {}),
        },
        {
          headers: {
            "Idempotency-Key": input.idempotencyKey || newIdempotencyKey(),
          },
          suppressErrorToast: true,
        },
      );
      return mapPurchaseOrderDto(dto);
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.purchases }),
        queryClient.invalidateQueries({ queryKey: queryKeys.products }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stockMovements() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
  });
}
