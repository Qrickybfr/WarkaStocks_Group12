
"use client";

import { Pencil, Ban } from "lucide-react";

import { DataTable } from "@/components/tables/DataTable";
import { Button } from "@/components/ui/button";

import type { Product } from "@/types/inventory";

export interface ProductRow extends Product {
  categoryName: string;
  totalStock: number;
  isLowStock: boolean;
}

interface ProductsTableProps {
  products: ProductRow[];
  canManage: boolean;
  onEdit: (product: Product) => void;
  onDeactivate: (product: Product) => void;
}

export function ProductsTable({
  products,
  canManage,
  onEdit,
  onDeactivate,
}: ProductsTableProps) {
  const columns = [
    {
      key: "sku" as const,
      header: "SKU",
      render: (product: ProductRow) => (
        <span className="font-mono text-xs font-medium">
          {product.sku}
        </span>
      ),
    },
    {
      key: "name" as const,
      header: "Product",
      render: (product: ProductRow) => (
        <span className="font-medium">
          {product.name}
        </span>
      ),
    },
    {
      key: "categoryName" as const,
      header: "Category",
    },
    {
      key: "unit" as const,
      header: "Unit",
    },
    {
      key: "price" as const,
      header: "Selling Price",
      render: (product: ProductRow) => (
        <span className="tabular-nums">
          {Number(product.price).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}
        </span>
      ),
    },
    {
      key: "totalStock" as const,
      header: "Total Stock",
      render: (product: ProductRow) => (
        <span className="font-medium tabular-nums">
          {product.totalStock} {product.unit}
        </span>
      ),
    },
    {
      key: "isLowStock" as const,
      header: "Stock Status",
      render: (product: ProductRow) => (
        <span
          className={
            product.isLowStock
              ? "inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300"
              : "inline-flex rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800 dark:bg-green-950 dark:text-green-300"
          }
        >
          {product.isLowStock ? "Low Stock" : "In Stock"}
        </span>
      ),
    },
    {
      key: "isActive" as const,
      header: "Status",
      render: (product: ProductRow) => (
        <span
          className={
            product.isActive
              ? "inline-flex rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800 dark:bg-green-950 dark:text-green-300"
              : "inline-flex rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-700 dark:bg-gray-800 dark:text-gray-300"
          }
        >
          {product.isActive ? "Active" : "Inactive"}
        </span>
      ),
    },
    ...(canManage
      ? [
          {
            key: "id" as const,
            header: "Actions",
            render: (product: ProductRow) => (
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`Edit ${product.name}`}
                  onClick={() => onEdit(product)}
                >
                  <Pencil className="size-4" />
                </Button>

                {product.isActive && (
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Deactivate ${product.name}`}
                    onClick={() => onDeactivate(product)}
                  >
                    <Ban className="size-4 text-destructive" />
                  </Button>
                )}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <DataTable
      columns={columns}
      data={products}
      getRowId={(product) => product.id}
    />
  );
}
