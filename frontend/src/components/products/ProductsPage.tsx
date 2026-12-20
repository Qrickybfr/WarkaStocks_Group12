
"use client";

import { useMemo, useState } from "react";
import { Plus, Package } from "lucide-react";

import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";

import { ProductsFilters } from "./ProductsFilters";
import { ProductsTable } from "./ProductsTable";
import { ProductDrawer } from "./ProductDrawer";

import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { useStockSettings } from "@/lib/hooks/platform/use-settings";

import type { Product } from "@/types/inventory";
import type { Role } from "@/types/platform";

interface ProductsPageProps {
  role: Role | null;
}

export function ProductsPage({ role }: ProductsPageProps) {
  const {
    products,
    categories,
    isLoading,
    error,
    getTotalStock,
    addProduct,
    updateProduct,
    deactivateProduct,
    retry,
  } = useProducts();

  const { getStock } = useStock();
  const { mode, currentBranchId } = useBranches();
  const stockSettingsQuery = useStockSettings();
  const lowStockAlertsEnabled =
    stockSettingsQuery.data?.lowStockAlertsEnabled ?? true;

  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] =
    useState<Product | null>(null);

  const [successMessage, setSuccessMessage] = useState("");

  const canManage = role === "STOREKEEPER";

  const productRows = useMemo(() => {
    return products.map((product) => {
      const category = categories.find(
        (item) => item.id === product.categoryId
      );

      const totalStock =
        canManage && mode === "multi" && currentBranchId
          ? getStock(product.id, currentBranchId)
          : getTotalStock(product.id);

      return {
        ...product,
        categoryName: category?.name ?? "Uncategorized",
        totalStock,
        isLowStock: lowStockAlertsEnabled && totalStock <= product.reorderPoint,
      };
    });
  }, [
    products,
    categories,
    canManage,
    mode,
    currentBranchId,
    lowStockAlertsEnabled,
    getStock,
    getTotalStock,
  ]);

  const filteredProducts = useMemo(() => {
    return productRows.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(search.toLowerCase()) ||
        product.sku.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        !categoryId || product.categoryId === categoryId;

      const matchesLowStock =
        !lowStockOnly || product.isLowStock;

      return (
        matchesSearch &&
        matchesCategory &&
        matchesLowStock
      );
    });
  }, [productRows, search, categoryId, lowStockOnly]);

  const openAddDrawer = () => {
    setSelectedProduct(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (product: Product) => {
    setSelectedProduct(product);
    setDrawerOpen(true);
  };

  const handleSave = (
    values: Parameters<typeof addProduct>[0]
  ) => {
    if (selectedProduct) {
      updateProduct(selectedProduct.id, values);
      setSuccessMessage("Product updated successfully.");
    } else {
      addProduct(values);
      setSuccessMessage("Product created successfully.");
    }
  };

  const handleDeactivate = (product: Product) => {
    const confirmed = window.confirm(
      `Are you sure you want to deactivate "${product.name}"?`
    );

    if (!confirmed) return;

    deactivateProduct(product.id);
    setSuccessMessage(`${product.name} was deactivated.`);
  };

  const resetFilters = () => {
    setSearch("");
    setCategoryId("");
    setLowStockOnly(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Package className="size-5 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Products</h1>
            {!isLoading && !error && products.length > 0 && (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                {filteredProducts.length}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your product catalogue and stock availability.
          </p>
        </div>

        {canManage && (
          <Button
            type="button"
            onClick={openAddDrawer}
            className="min-h-11 w-full sm:w-auto"
          >
            <Plus className="size-4" />
            Add Product
          </Button>
        )}
      </div>

      {successMessage && (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
        >
          {successMessage}
          <button
            type="button"
            className="ml-3 font-semibold underline"
            onClick={() => setSuccessMessage("")}
          >
            Dismiss
          </button>
        </div>
      )}

      <ProductsFilters
        search={search}
        categoryId={categoryId}
        lowStockOnly={lowStockOnly}
        categories={categories}
        onSearchChange={setSearch}
        onCategoryChange={setCategoryId}
        onLowStockChange={setLowStockOnly}
        onReset={resetFilters}
      />

      {isLoading ? (
        <LoadingState message="Loading products..." />
      ) : error ? (
        <ErrorState
          title="Unable to load products"
          description={error}
          onRetry={() => void retry()}
        />
      ) : products.length === 0 ? (
        <EmptyState
          title="No products yet"
          description="Start by adding your first product to the catalogue."
          action={
            canManage ? (
              <Button onClick={openAddDrawer}>
                <Plus className="size-4" />
                Add your first product
              </Button>
            ) : undefined
          }
        />
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          title="No matching products"
          description="Try changing your search or filters."
          action={
            <Button
              variant="outline"
              onClick={resetFilters}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <ProductsTable
          products={filteredProducts}
          canManage={canManage}
          onEdit={openEditDrawer}
          onDeactivate={handleDeactivate}
        />
      )}

      <ProductDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        product={selectedProduct}
        categories={categories}
        existingProducts={products}
        onSave={handleSave}
      />
    </div>
  );
}
