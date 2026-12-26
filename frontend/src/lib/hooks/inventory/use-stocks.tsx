"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext } from "react";
import { fetchCurrentSession } from "@/components/auth/auth-api";
import { apiClient, idempotencyKey as newIdempotencyKey } from "@/lib/api/client";
import {
  flattenStockItems,
  mapLocationDto,
  mapStockMovementDto,
  type BackendLocationDTO,
  type BackendStockItemDTO,
  type BackendStockMovementDTO,
} from "@/lib/api/mappers/inventory";
import { fetchAllPages } from "@/lib/api/pagination";
import { getErrorMessage } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";
import type { StockLevel, StockMovement } from "@/types/inventory";
import type { Location } from "@/types/platform";

type TransferInput = {
  productId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: number;
  reason?: string;
  idempotencyKey?: string;
};

type AdjustmentInput = {
  productId: string;
  locationId: string;
  quantity: number;
  type: "COUNT" | "DAMAGE";
  reason: string;
  idempotencyKey?: string;
};

type StockContextType = {
  locations: Location[];
  stockLevels: StockLevel[];
  movements: StockMovement[];
  isLoading: boolean;
  error: string | null;
  retry: () => void;
  getStock: (productId: string, locationId: string) => number;
  transferStock: (input: TransferInput) => Promise<void>;
  adjustStock: (input: AdjustmentInput) => Promise<void>;
};

const StockContext = createContext<StockContextType | null>(null);

export function StockProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();

  const sessionQuery = useQuery({
    queryKey: queryKeys.session,
    queryFn: () => fetchCurrentSession(),
    staleTime: 30_000,
  });

  const session = sessionQuery.data ?? null;
  const businessStatus = session?.business?.status ?? null;
  const isBusinessActive = !businessStatus || businessStatus === "ACTIVE";
  const canReadTenantStock =
    Boolean(session?.business?.id) &&
    isBusinessActive &&
    session?.role !== "SUPER_ADMIN" &&
    !session?.mustChangePassword;
  const canReadMovements =
    canReadTenantStock &&
    (session?.role === "BUSINESS_ADMIN" || session?.role === "STOREKEEPER");

  const locationsQuery = useQuery<Location[]>({
    queryKey: queryKeys.locations,
    enabled: canReadTenantStock,
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendLocationDTO>((page, pageSize) =>
        apiClient.get(`/locations?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapLocationDto);
    },
  });

  const stockQuery = useQuery<StockLevel[]>({
    queryKey: queryKeys.stock,
    enabled: canReadTenantStock,
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendStockItemDTO>((page, pageSize) =>
        apiClient.get(`/stock?page=${page}&pageSize=${pageSize}`),
      );
      return flattenStockItems(dtos);
    },
  });

  const movementsQuery = useQuery<StockMovement[]>({
    queryKey: queryKeys.stockMovements(),
    enabled: canReadMovements,
    queryFn: async () => {
      const dtos = await fetchAllPages<BackendStockMovementDTO>(
        (page, pageSize) =>
          apiClient.get(`/stock/movements?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapStockMovementDto);
    },
  });

  const invalidateStockRelated = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
      queryClient.invalidateQueries({ queryKey: queryKeys.stockMovements() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.products }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
    ]);
  }, [queryClient]);

  const transferMutation = useMutation({
    mutationFn: async (input: TransferInput) => {
      const { idempotencyKey, ...body } = input;
      await apiClient.post(
        "/stock/transfer",
        {
          ...body,
          ...(body.reason?.trim() ? { reason: body.reason.trim() } : {}),
        },
        {
          headers: {
            "Idempotency-Key": idempotencyKey ?? newIdempotencyKey(),
          },
        },
      );
    },
    onSuccess: invalidateStockRelated,
  });

  const adjustMutation = useMutation({
    mutationFn: async (input: AdjustmentInput) => {
      const { idempotencyKey, ...body } = input;
      await apiClient.post("/stock/adjust", body, {
        headers: {
          "Idempotency-Key": idempotencyKey ?? newIdempotencyKey(),
        },
      });
    },
    onSuccess: invalidateStockRelated,
  });

  const locations = locationsQuery.data ?? [];
  const stockLevels = stockQuery.data ?? [];
  const movements = movementsQuery.data ?? [];

  const getStock = useCallback(
    (productId: string, locationId: string) => {
      return (
        stockLevels.find(
          (item) =>
            item.productId === productId && item.locationId === locationId,
        )?.quantity ?? 0
      );
    },
    [stockLevels],
  );

  const errorObj =
    locationsQuery.error ?? stockQuery.error ?? movementsQuery.error ?? null;

  return (
    <StockContext.Provider
      value={{
        locations,
        stockLevels,
        movements,
        isLoading:
          locationsQuery.isLoading ||
          stockQuery.isLoading ||
          (canReadMovements && movementsQuery.isLoading),
        error: errorObj ? getErrorMessage(errorObj) : null,
        retry: () => {
          void Promise.all([
            locationsQuery.refetch(),
            stockQuery.refetch(),
            canReadMovements ? movementsQuery.refetch() : Promise.resolve(),
          ]);
        },
        getStock,
        transferStock: (input) => transferMutation.mutateAsync(input),
        adjustStock: (input) => adjustMutation.mutateAsync(input),
      }}
    >
      {children}
    </StockContext.Provider>
  );
}

export function useStock() {
  const context = useContext(StockContext);
  if (!context) {
    throw new Error("useStock must be used inside StockProvider");
  }
  return context;
}
