
"use client";

import { Search, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { Category } from "@/types/inventory";

interface ProductsFiltersProps {
  search: string;
  categoryId: string;
  lowStockOnly: boolean;
  categories: Category[];
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onLowStockChange: (value: boolean) => void;
  onReset: () => void;
}

export function ProductsFilters({
  search,
  categoryId,
  lowStockOnly,
  categories,
  onSearchChange,
  onCategoryChange,
  onLowStockChange,
  onReset,
}: ProductsFiltersProps) {
  return (
    <div className="space-y-4 rounded-xl border bg-card p-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

          <Input
            value={search}
            onChange={(event) =>
              onSearchChange(event.target.value)
            }
            placeholder="Search by product name or SKU..."
            aria-label="Search products"
            className="pl-10"
          />
        </div>

        <select
          value={categoryId}
          onChange={(event) =>
            onCategoryChange(event.target.value)
          }
          aria-label="Filter by category"
          className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <option value="">All categories</option>

          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(event) =>
              onLowStockChange(event.target.checked)
            }
            className="size-4 accent-primary"
          />

          Show low-stock products only
        </label>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onReset}
        >
          <RotateCcw className="size-4" />
          Reset filters
        </Button>
      </div>
    </div>
  );
}
