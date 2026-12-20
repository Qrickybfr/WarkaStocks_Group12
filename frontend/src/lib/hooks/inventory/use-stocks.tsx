"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext } from "react";
import { getErrorMessage } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";
import {
  adjustTempStock,
  listTempLocations,
  listTempStockLevels,
  listTempStockMovements,
  transferTempStock,
} from "@/lib/temp-store/store-api";
import type { StockLevel, StockMovement } from "@/types/inventory";
import type { Location } from "@/types/platform";

type TransferInput = {
  productId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: number;
  reason?: string;
};

type AdjustmentInput = {
  productId: string;
  locationId: string;
  quantity: number;
  type: "COUNT" | "DAMAGE";
  reason: string;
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

  const locationsQuery = useQuery<Location[]>({
    queryKey: queryKeys.locations,
    queryFn: () => listTempLocations(),
  });

  const stockQuery = useQuery<StockLevel[]>({
    queryKey: queryKeys.stock,
    queryFn: () => listTempStockLevels(),
  });

  const movementsQuery = useQuery<StockMovement[]>({
    queryKey: queryKeys.stockMovements(),
    queryFn: () => listTempStockMovements(),
  });

  const invalidateStockRelated = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
      queryClient.invalidateQueries({ queryKey: queryKeys.products }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
    ]);
  }, [queryClient]);

  const transferMutation = useMutation({
    mutationFn: (input: TransferInput) => transferTempStock(input),
    onSuccess: invalidateStockRelated,
  });

  const adjustMutation = useMutation({
    mutationFn: (input: AdjustmentInput) => adjustTempStock(input),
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
          movementsQuery.isLoading,
        error: errorObj ? getErrorMessage(errorObj) : null,
        retry: () => {
          void Promise.all([
            locationsQuery.refetch(),
            stockQuery.refetch(),
            movementsQuery.refetch(),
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
