
"use client";

import { Search, RotateCcw } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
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
  const hasFilters = Boolean(search || categoryId || lowStockOnly);

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search by product name or SKU..."
          aria-label="Search products"
          className="h-11 bg-card pl-10"
        />
      </div>

      <Select
        value={categoryId}
        onValueChange={onCategoryChange}
        aria-label="Filter by category"
        className="bg-card sm:w-48"
      >
        <option value="">All categories</option>

        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </Select>

      <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-input bg-card px-3.5 text-sm whitespace-nowrap">
        <input
          type="checkbox"
          checked={lowStockOnly}
          onChange={(event) => onLowStockChange(event.target.checked)}
          className="size-4 accent-primary"
        />
        <span>Low stock only</span>
      </label>

      {hasFilters && (
        <Button
          type="button"
          variant="ghost"
          onClick={onReset}
          className="h-11 shrink-0"
        >
          <RotateCcw className="size-4" />
          <span>Reset</span>
        </Button>
      )}
    </div>
  );
}
