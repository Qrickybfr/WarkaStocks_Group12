"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, idempotencyKey as newIdempotencyKey } from "@/lib/api/client";
import { useMockArea } from "@/lib/api/flags";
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
import {
  cancelTempPurchaseOrder,
  createTempPurchaseOrder,
  createTempSupplier,
  listTempPurchaseOrders,
  listTempSuppliers,
  receiveTempPurchaseOrder,
  type CreatePurchaseOrderInput,
} from "@/lib/temp-store/store-api";
import type { PurchaseOrder, Supplier } from "@/types/commerce";

export interface ReceivePurchaseOrderInput {
  id: string;
  idempotencyKey: string;
  locationId?: string;
  items?: { itemId: string; quantity: number }[];
}

export function usePurchaseOrders() {
  const isMockPurchases = useMockArea("PURCHASES");

  return useQuery<PurchaseOrder[]>({
    queryKey: queryKeys.purchases,
    queryFn: async () => {
      if (isMockPurchases) return listTempPurchaseOrders();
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

export function useSuppliers(options?: { enabled?: boolean; q?: string }) {
  const isMockPurchases = useMockArea("PURCHASES");
  const enabled = options?.enabled ?? true;
  const trimmedQ = options?.q?.trim() ?? "";

  return useQuery<Supplier[]>({
    queryKey: trimmedQ
      ? [...queryKeys.suppliers, trimmedQ]
      : queryKeys.suppliers,
    enabled,
    queryFn: async () => {
      if (isMockPurchases) {
        const list = await listTempSuppliers();
        if (!trimmedQ) return list;
        const lower = trimmedQ.toLowerCase();
        return list.filter((s) => s.name.toLowerCase().includes(lower));
      }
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
  const isMockPurchases = useMockArea("PURCHASES");

  return useMutation({
    mutationFn: async (input: {
      name: string;
      phone?: string;
      leadTimeDays: number;
    }) => {
      if (isMockPurchases) return createTempSupplier(input);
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

export function useCreatePurchaseOrder() {
  const queryClient = useQueryClient();
  const isMockPurchases = useMockArea("PURCHASES");

  return useMutation({
    mutationFn: async (payload: CreatePurchaseOrderInput) => {
      if (isMockPurchases) return createTempPurchaseOrder(payload);
      if (!payload.supplierId) {
        throw new Error("Supplier ID is required.");
      }
      const items = payload.items.map((item) => {
        if (!item.productId) {
          throw new Error(`Product ID is missing for ${item.name}.`);
        }
        return {
          productId: item.productId,
          quantity: item.quantityOrdered,
          unitCost: item.unitCost,
        };
      });
      const dto = await apiClient.post<BackendPurchaseOrderDTO>(
        "/purchase-orders",
        toCreatePurchaseOrderPayload({
          supplierId: payload.supplierId,
          locationId: payload.locationId,
          expectedAt: payload.expectedAt,
          items,
        }),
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

export function useIssuePurchaseOrder() {
  const queryClient = useQueryClient();
  const isMockPurchases = useMockArea("PURCHASES");

  return useMutation({
    mutationFn: async (id: string) => {
      if (isMockPurchases) {
        const list = await listTempPurchaseOrders();
        const found = list.find((po) => po.id === id);
        if (!found) throw new Error("Purchase order not found.");
        return found;
      }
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
  const isMockPurchases = useMockArea("PURCHASES");

  return useMutation({
    mutationFn: async (id: string) => {
      if (isMockPurchases) return cancelTempPurchaseOrder(id);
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
  const isMockPurchases = useMockArea("PURCHASES");

  return useMutation({
    mutationFn: async (input: ReceivePurchaseOrderInput) => {
      if (isMockPurchases) {
        return receiveTempPurchaseOrder(input.id, {
          idempotencyKey: input.idempotencyKey,
        });
      }
      const dto = await apiClient.post<BackendPurchaseOrderDTO>(
        `/purchase-orders/${input.id}/receive`,
        {
          ...(input.locationId ? { locationId: input.locationId } : {}),
          items: input.items ?? [],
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
