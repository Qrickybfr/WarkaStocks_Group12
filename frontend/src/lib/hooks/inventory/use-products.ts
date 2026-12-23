"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { apiClient } from "@/lib/api/client";
import { useMockArea } from "@/lib/api/flags";
import {
  flattenStockItems,
  mapCategoryDto,
  mapProductDto,
  toCreateProductPayload,
  toUpdateProductPayload,
  type BackendCategoryDTO,
  type BackendProductDTO,
  type BackendStockItemDTO,
} from "@/lib/api/mappers/inventory";
import { fetchAllPages } from "@/lib/api/pagination";
import { getErrorMessage } from "@/lib/errors";
import { queryKeys } from "@/lib/query-keys";
import {
  createTempCategory,
  createTempProduct,
  deleteTempProduct,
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
  openingStock?: number;
  openingLocationId?: string | null;
}

export function useProducts() {
  const queryClient = useQueryClient();
  const isMockProducts = useMockArea("PRODUCTS");
  const isMockStock = useMockArea("STOCK");

  const productsQuery = useQuery<Product[]>({
    queryKey: queryKeys.products,
    queryFn: async () => {
      if (isMockProducts) return listTempProducts();
      const dtos = await fetchAllPages<BackendProductDTO>((page, pageSize) =>
        apiClient.get(`/products?active=true&page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapProductDto);
    },
  });

  const categoriesQuery = useQuery<Category[]>({
    queryKey: queryKeys.categories,
    queryFn: async () => {
      if (isMockProducts) return listTempCategories();
      const dtos = await fetchAllPages<BackendCategoryDTO>((page, pageSize) =>
        apiClient.get(`/categories?page=${page}&pageSize=${pageSize}`),
      );
      return dtos.map(mapCategoryDto);
    },
  });

  const stockQuery = useQuery<StockLevel[]>({
    queryKey: queryKeys.stock,
    queryFn: async () => {
      if (isMockStock) return listTempStockLevels();
      const dtos = await fetchAllPages<BackendStockItemDTO>((page, pageSize) =>
        apiClient.get(`/stock?page=${page}&pageSize=${pageSize}`),
      );
      return flattenStockItems(dtos);
    },
  });

  const invalidateProductRelated = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.products }),
      queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
      queryClient.invalidateQueries({ queryKey: queryKeys.stockMovements() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
      queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
    ]);
  }, [queryClient]);

  const addMutation = useMutation({
    mutationFn: async (values: ProductFormValues) => {
      if (isMockProducts) return createTempProduct(values);
      const dto = await apiClient.post<BackendProductDTO>(
        "/products",
        toCreateProductPayload(values),
        { suppressErrorToast: true },
      );
      return mapProductDto(dto);
    },
    onSuccess: invalidateProductRelated,
  });

  const updateMutation = useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id: string;
      values: ProductFormValues;
    }) => {
      if (isMockProducts) return updateTempProduct(id, values);
      const dto = await apiClient.patch<BackendProductDTO>(
        `/products/${id}`,
        toUpdateProductPayload(values),
        { suppressErrorToast: true },
      );
      return mapProductDto(dto);
    },
    onSuccess: invalidateProductRelated,
  });

  const deactivateMutation = useMutation({
    mutationFn: async (id: string) => {
      if (isMockProducts) return deleteTempProduct(id);
      await apiClient.post(`/products/${id}/deactivate`);
    },
    onSuccess: invalidateProductRelated,
  });

  const addCategoryMutation = useMutation({
    mutationFn: async (name: string) => {
      if (isMockProducts) return createTempCategory(name);
      const dto = await apiClient.post<BackendCategoryDTO>(
        "/categories",
        { name: name.trim() },
        { suppressErrorToast: true },
      );
      return mapCategoryDto(dto);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.categories });
    },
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
    addCategory: (name: string) => addCategoryMutation.mutateAsync(name),
    retry: () =>
      Promise.all([
        productsQuery.refetch(),
        categoriesQuery.refetch(),
        stockQuery.refetch(),
      ]),
  };
}
