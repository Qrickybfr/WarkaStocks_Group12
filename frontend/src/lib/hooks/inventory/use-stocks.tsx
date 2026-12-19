
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import type {
  StockLevel,
  StockMovement,
  StockTransfer,
  StockAdjustment,
  MovementType,
} from "@/types/inventory";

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
  transfers: StockTransfer[];
  adjustments: StockAdjustment[];
  isLoading: boolean;
  error: string | null;
  retry: () => void;
  getStock: (productId: string, locationId: string) => number;
  transferStock: (input: TransferInput) => void;
  adjustStock: (input: AdjustmentInput) => void;
};

const INITIAL_LOCATIONS: Location[] = [
  { id: "loc-1", name: "Main Store", type: "SHOWROOM" },
  { id: "loc-2", name: "Warehouse", type: "DEPOT" },
];

const INITIAL_STOCK: StockLevel[] = [
  { productId: "prod-1", locationId: "loc-1", quantity: 25 },
  { productId: "prod-1", locationId: "loc-2", quantity: 10 },
  { productId: "prod-2", locationId: "loc-1", quantity: 12 },
  { productId: "prod-2", locationId: "loc-2", quantity: 8 },
  { productId: "prod-3", locationId: "loc-1", quantity: 5 },
  { productId: "prod-3", locationId: "loc-2", quantity: 15 },
  { productId: "prod-4", locationId: "loc-1", quantity: 30 },
  { productId: "prod-5", locationId: "loc-2", quantity: 3 },
];

type StockProviderProps = {
  children: React.ReactNode;
};

const StockContext = createContext<StockContextType | null>(null);

export function StockProvider({ children }: StockProviderProps) {
  const [stockLevels, setStockLevels] = useState(INITIAL_STOCK);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [transfers, setTransfers] = useState<StockTransfer[]>([]);
  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [isLoading] = useState(false);
  const [error] = useState<string | null>(null);

  const getStock = useCallback(
    (productId: string, locationId: string) => {
      return (
        stockLevels.find(
          (item) =>
            item.productId === productId &&
            item.locationId === locationId
        )?.quantity ?? 0
      );
    },
    [stockLevels]
  );

  const transferStock = useCallback(
    (input: TransferInput) => {
      const {
        productId,
        fromLocationId,
        toLocationId,
        quantity,
        reason,
      } = input;

      if (fromLocationId === toLocationId) {
        throw new Error("Source and destination must be different.");
      }

      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Quantity must be a positive integer.");
      }

      const sourceStock = getStock(productId, fromLocationId);

      if (sourceStock < quantity) {
        throw new Error("Not enough stock at the source location.");
      }

      const now = new Date().toISOString();
      const transferId = crypto.randomUUID();

      setStockLevels((previous) => {
        const next = [...previous];

        const sourceIndex = next.findIndex(
          (item) =>
            item.productId === productId &&
            item.locationId === fromLocationId
        );

        const destinationIndex = next.findIndex(
          (item) =>
            item.productId === productId &&
            item.locationId === toLocationId
        );

        next[sourceIndex] = {
          ...next[sourceIndex],
          quantity: next[sourceIndex].quantity - quantity,
        };

        if (destinationIndex >= 0) {
          next[destinationIndex] = {
            ...next[destinationIndex],
            quantity: next[destinationIndex].quantity + quantity,
          };
        } else {
          next.push({
            productId,
            locationId: toLocationId,
            quantity,
          });
        }

        return next;
      });

      setTransfers((previous) => [
        ...previous,
        {
          id: transferId,
          productId,
          fromLocationId,
          toLocationId,
          quantity,
          reason,
          createdAt: now,
        },
      ]);

      setMovements((previous) => [
        ...previous,
        {
          id: crypto.randomUUID(),
          productId,
          locationId: fromLocationId,
          type: "TRANSFER_OUT" as MovementType,
          quantity: -quantity,
          note: reason || "Stock transferred out",
          createdAt: now,
        },
        {
          id: crypto.randomUUID(),
          productId,
          locationId: toLocationId,
          type: "TRANSFER_IN" as MovementType,
          quantity,
          note: reason || "Stock transferred in",
          createdAt: now,
        },
      ]);
    },
    [getStock]
  );

  const adjustStock = useCallback(
    (input: AdjustmentInput) => {
      const { productId, locationId, quantity, type, reason } = input;

      if (!reason.trim()) {
        throw new Error("A reason is required.");
      }

      if (!Number.isInteger(quantity) || quantity < 0) {
        throw new Error("Quantity must be a valid non-negative integer.");
      }

      const currentStock = getStock(productId, locationId);

      const difference =
        type === "COUNT" ? quantity - currentStock : -quantity;

      if (currentStock + difference < 0) {
        throw new Error("Stock cannot be adjusted below zero.");
      }

      const now = new Date().toISOString();

      setStockLevels((previous) => {
        const exists = previous.some(
          (item) =>
            item.productId === productId &&
            item.locationId === locationId
        );

        if (exists) {
          return previous.map((item) =>
            item.productId === productId &&
            item.locationId === locationId
              ? { ...item, quantity: item.quantity + difference }
              : item
          );
        }

        return [
          ...previous,
          {
            productId,
            locationId,
            quantity: difference,
          },
        ];
      });

      setAdjustments((previous) => [
        ...previous,
        {
          id: crypto.randomUUID(),
          productId,
          locationId,
          newQuantity: currentStock + difference,
          reason: reason.trim(),
          type,
          createdAt: now,
        },
      ]);

      setMovements((previous) => [
        ...previous,
        {
          id: crypto.randomUUID(),
          productId,
          locationId,
          type: type === "DAMAGE" ? "DAMAGE" : "ADJUSTMENT",
          quantity: difference,
          note: reason.trim(),
          createdAt: now,
        },
      ]);
    },
    [getStock]
  );

  const retry = useCallback(() => {}, []);

  const value = useMemo(
    () => ({
      locations: INITIAL_LOCATIONS,
      stockLevels,
      movements,
      transfers,
      adjustments,
      isLoading,
      error,
      retry,
      getStock,
      transferStock,
      adjustStock,
    }),
    [
      stockLevels,
      movements,
      transfers,
      adjustments,
      isLoading,
      error,
      retry,
      getStock,
      transferStock,
      adjustStock,
    ]
  );

  return (
    <StockContext.Provider value={value}>
      {children}
    </StockContext.Provider>
  );
}

export function useStock() {
  const context = useContext(StockContext);

  if (!context) {
    throw new Error("useStock must be used inside StockProvider.");
  }

  return context;
}
