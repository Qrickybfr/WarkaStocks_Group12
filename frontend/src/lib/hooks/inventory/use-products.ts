
"use client";

import { useEffect, useState } from "react";
import type {
  Product,
  Category,
  StockLevel,
} from "@/types/inventory";

export interface ProductFormValues {
  categoryId: string | null;
  sku: string;
  name: string;
  unit: string;
  price: string;
  costPrice: string;
  reorderPoint: number;
  leadTimeDays: number;
}

const MOCK_CATEGORIES: Category[] = [
  { id: "cat-1", name: "Electronics" },
  { id: "cat-2", name: "Food & Beverages" },
  { id: "cat-3", name: "Clothing" },
  { id: "cat-4", name: "Household" },
];

const MOCK_PRODUCTS: Product[] = [
  {
    id: "prod-1",
    categoryId: "cat-1",
    sku: "ELEC-001",
    name: "Wireless Mouse",
    unit: "Piece",
    price: "850",
    costPrice: "600",
    reorderPoint: 20,
    leadTimeDays: 5,
    isActive: true,
  },
  {
    id: "prod-2",
    categoryId: "cat-1",
    sku: "ELEC-002",
    name: "USB Keyboard",
    unit: "Piece",
    price: "1200",
    costPrice: "900",
    reorderPoint: 15,
    leadTimeDays: 7,
    isActive: true,
  },
  {
    id: "prod-3",
    categoryId: "cat-2",
    sku: "FOOD-001",
    name: "Bottled Water",
    unit: "Carton",
    price: "250",
    costPrice: "180",
    reorderPoint: 50,
    leadTimeDays: 2,
    isActive: true,
  },
  {
    id: "prod-4",
    categoryId: "cat-3",
    sku: "CLTH-001",
    name: "Cotton T-Shirt",
    unit: "Piece",
    price: "650",
    costPrice: "400",
    reorderPoint: 10,
    leadTimeDays: 10,
    isActive: true,
  },
  {
    id: "prod-5",
    categoryId: "cat-4",
    sku: "HOME-001",
    name: "Cleaning Liquid",
    unit: "Bottle",
    price: "180",
    costPrice: "120",
    reorderPoint: 25,
    leadTimeDays: 4,
    isActive: false,
  },
];

const MOCK_STOCK_LEVELS: StockLevel[] = [
  { productId: "prod-1", locationId: "loc-1", quantity: 12 },
  { productId: "prod-1", locationId: "loc-2", quantity: 15 },
  { productId: "prod-2", locationId: "loc-1", quantity: 40 },
  { productId: "prod-2", locationId: "loc-2", quantity: 10 },
  { productId: "prod-3", locationId: "loc-1", quantity: 20 },
  { productId: "prod-3", locationId: "loc-2", quantity: 15 },
  { productId: "prod-4", locationId: "loc-1", quantity: 8 },
  { productId: "prod-4", locationId: "loc-2", quantity: 10 },
  { productId: "prod-5", locationId: "loc-1", quantity: 5 },
];

export function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories] = useState<Category[]>(MOCK_CATEGORIES);
  const [stockLevels, setStockLevels] =
    useState<StockLevel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Simulate fetching products from the backend.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setProducts(MOCK_PRODUCTS);
      setStockLevels(MOCK_STOCK_LEVELS);
      setIsLoading(false);
    }, 400);

    return () => window.clearTimeout(timer);
  }, []);

  // Calculate total stock across all locations.
  function getTotalStock(productId: string): number {
    return stockLevels
      .filter((stock) => stock.productId === productId)
      .reduce((total, stock) => total + stock.quantity, 0);
  }

  // Add a new product.
  function addProduct(values: ProductFormValues): Product {
    const newProduct: Product = {
      id: `prod-${Date.now()}`,
      ...values,
      isActive: true,
    };

    setProducts((current) => [newProduct, ...current]);

    return newProduct;
  }

  // Update an existing product.
  function updateProduct(
    id: string,
    values: ProductFormValues
  ): void {
    setProducts((current) =>
      current.map((product) =>
        product.id === id
          ? { ...product, ...values }
          : product
      )
    );
  }

  // Deactivate instead of deleting a product.
  function deactivateProduct(id: string): void {
    setProducts((current) =>
      current.map((product) =>
        product.id === id
          ? { ...product, isActive: false }
          : product
      )
    );
  }

  // Reload mock data.
  function retry(): void {
    setIsLoading(true);
    setError(null);

    window.setTimeout(() => {
      setProducts(MOCK_PRODUCTS);
      setStockLevels(MOCK_STOCK_LEVELS);
      setIsLoading(false);
    }, 400);
  }

  return {
    products,
    categories,
    stockLevels,
    isLoading,
    error,
    getTotalStock,
    addProduct,
    updateProduct,
    deactivateProduct,
    retry,
    setStockLevels,
  };
}
