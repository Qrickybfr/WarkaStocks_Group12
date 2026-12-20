"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { getErrorMessage } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";
import {
  createTempProduct,
  listTempCategories,
  listTempProducts,
  listTempStockLevels,
  updateTempProduct,
} from "@/lib/temp-store/store-api";
import type { Category, Product, StockLevel } from "@/types/inventory";

export interface ProductFormValues {
  categoryId: string | null;
  sku: string;
  name: string;
  unit: string;
  price: string;
  costPrice: string;
  reorderPoint: number;
  leadTimeDays: number;
  imageUrl?: string;
}

export function useProducts() {
  const queryClient = useQueryClient();

  const productsQuery = useQuery<Product[]>({
    queryKey: queryKeys.products,
    queryFn: () => listTempProducts(),
  });

  const categoriesQuery = useQuery<Category[]>({
    queryKey: queryKeys.categories,
    queryFn: () => listTempCategories(),
  });

  const stockQuery = useQuery<StockLevel[]>({
    queryKey: queryKeys.stock,
    queryFn: () => listTempStockLevels(),
  });

  const invalidateProductRelated = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.products }),
      queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
    ]);
  }, [queryClient]);

  const addMutation = useMutation({
    mutationFn: (values: ProductFormValues) => createTempProduct(values),
    onSuccess: invalidateProductRelated,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: ProductFormValues }) =>
      updateTempProduct(id, values),
    onSuccess: invalidateProductRelated,
  });

  const deactivateMutation = useMutation({
    mutationFn: (id: string) => updateTempProduct(id, { isActive: false }),
    onSuccess: invalidateProductRelated,
  });

  const products = productsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];
  const stockLevels = stockQuery.data ?? [];

  const getTotalStock = useCallback(
    (productId: string): number => {
      return stockLevels
        .filter((stock) => stock.productId === productId)
        .reduce((total, stock) => total + stock.quantity, 0);
    },
    [stockLevels],
  );

  const errorObj =
    productsQuery.error ?? categoriesQuery.error ?? stockQuery.error ?? null;

  return {
    products,
    categories,
    stockLevels,
    isLoading:
      productsQuery.isLoading ||
      categoriesQuery.isLoading ||
      stockQuery.isLoading,
    error: errorObj ? getErrorMessage(errorObj) : null,
    getTotalStock,
    addProduct: (values: ProductFormValues) => addMutation.mutateAsync(values),
    updateProduct: (id: string, values: ProductFormValues) =>
      updateMutation.mutateAsync({ id, values }),
    deactivateProduct: (id: string) => deactivateMutation.mutateAsync(id),
    retry: () =>
      Promise.all([
        productsQuery.refetch(),
        categoriesQuery.refetch(),
        stockQuery.refetch(),
      ]),
  };
}
