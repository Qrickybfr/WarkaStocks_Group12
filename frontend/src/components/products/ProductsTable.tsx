"use client";

import { useState } from "react";
import { Package, Pencil, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";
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
  const [activeProduct, setActiveProduct] = useState<ProductRow | null>(null);

  return (
    <>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <button
            key={product.id}
            type="button"
            onClick={() => setActiveProduct(product)}
            className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-border bg-card text-left shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="flex h-44 w-full shrink-0 items-center justify-center overflow-hidden border-b border-border bg-muted/20 p-2">
              {product.imageUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={product.imageUrl}
                  alt={product.name}
                  className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
                />
              ) : (
                <div className="flex size-14 items-center justify-center rounded-full bg-secondary text-primary">
                  <Package className="size-7" aria-hidden="true" />
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col justify-center p-4">
              <h3 className="line-clamp-1 text-base font-semibold text-foreground">
                {product.name}
              </h3>
              <p className="mt-1 line-clamp-1 text-xs font-medium text-muted-foreground">
                {product.categoryName}
              </p>
            </div>
          </button>
        ))}
      </div>

      <Dialog
        open={activeProduct !== null}
        onOpenChange={(open) => {
          if (!open) setActiveProduct(null);
        }}
        title={activeProduct?.name ?? "Product details"}
        description={activeProduct?.categoryName}
      >
        {activeProduct && (
          <div className="space-y-4">
            {activeProduct.imageUrl && (
              <div className="overflow-hidden rounded-lg border border-border bg-muted/20">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activeProduct.imageUrl}
                  alt={activeProduct.name}
                  className="h-44 w-full object-contain"
                />
              </div>
            )}

            <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Unit</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {activeProduct.unit}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted-foreground">Stock</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                  {activeProduct.totalStock} {activeProduct.unit}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted-foreground">Cost Price</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                  {formatMoney(activeProduct.costPrice)}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted-foreground">Selling Price</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                  {formatMoney(activeProduct.price)}
                </dd>
              </div>

              <div className="col-span-2">
                <dt className="text-xs text-muted-foreground">Stock Status</dt>
                <dd className="mt-1">
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      activeProduct.isLowStock
                        ? "bg-warning-soft text-warning"
                        : "bg-success-soft text-success",
                    )}
                  >
                    {activeProduct.isLowStock ? "Low Stock" : "In Stock"}
                  </span>
                </dd>
              </div>
            </dl>

            {canManage && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const target = activeProduct;
                    setActiveProduct(null);
                    onEdit(target);
                  }}
                >
                  <Pencil className="size-4" aria-hidden="true" />
                  <span>Edit</span>
                </Button>

                {activeProduct.isActive && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      const target = activeProduct;
                      setActiveProduct(null);
                      onDeactivate(target);
                    }}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span>Remove</span>
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
