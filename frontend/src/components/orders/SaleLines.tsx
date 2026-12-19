"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { lineTotal } from "@/components/orders/cents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatMoney, formatQuantity } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Product } from "@/types/inventory";

export interface SaleLineItem {
  product: Product;
  quantity: number;
}

interface SaleLinesProps {
  lines: SaleLineItem[];
  availableByProductId: Record<string, number>;
  onChangeQuantity: (productId: string, quantity: number) => void;
  onRemove: (productId: string) => void;
}

export function SaleLines({
  lines,
  availableByProductId,
  onChangeQuantity,
  onRemove,
}: SaleLinesProps) {
  if (lines.length === 0) {
    return (
      <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
        <EmptyState
          title="No items added yet"
          description="Search for products above and tap to add them to this sale."
        />
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-border bg-card shadow-xs">
      <div className="border-b border-border px-4 py-3 sm:px-5">
        <h2 className="text-sm font-semibold text-foreground">
          Sale Items ({lines.length})
        </h2>
      </div>

      <ul className="divide-y divide-border">
        {lines.map(({ product, quantity }) => {
          const available = availableByProductId[product.id] ?? 0;
          const isOverStock = quantity > available;

          return (
            <li
              key={product.id}
              className={cn(
                "flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5",
                isOverStock && "bg-danger-soft text-danger",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{product.name}</p>
                <p
                  className={cn(
                    "text-xs",
                    isOverStock ? "text-danger" : "text-muted-foreground",
                  )}
                >
                  {formatMoney(product.price)} each
                </p>
                {isOverStock && (
                  <p className="mt-1 text-xs font-semibold text-danger">
                    Only {formatQuantity(available)} available
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={quantity <= 1}
                    onClick={() => onChangeQuantity(product.id, quantity - 1)}
                    aria-label={`Decrease quantity of ${product.name}`}
                  >
                    <Minus className="size-4" aria-hidden="true" />
                  </Button>

                  <Input
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    value={quantity}
                    onChange={(e) => {
                      const parsed = Number.parseInt(e.target.value, 10);
                      if (Number.isFinite(parsed) && parsed >= 1) {
                        onChangeQuantity(product.id, parsed);
                      }
                    }}
                    aria-label={`Quantity for ${product.name}`}
                    className="w-16 text-center"
                  />

                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => onChangeQuantity(product.id, quantity + 1)}
                    aria-label={`Increase quantity of ${product.name}`}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                  </Button>
                </div>

                <span className="min-w-24 text-right text-sm font-semibold">
                  {formatMoney(lineTotal(product.price, quantity))}
                </span>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onRemove(product.id)}
                  aria-label={`Remove ${product.name}`}
                  className="text-muted-foreground hover:text-danger"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

