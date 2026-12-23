"use client";

import { Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { formatMoney, formatQuantity } from "@/lib/formatters";
import type { Product, StockLevel } from "@/types/inventory";

interface ProductSearchProps {
  products: Product[];
  stock: StockLevel[];
  locationId: string;
  isLoading?: boolean;
  onAddProduct: (product: Product) => void;
  onSearch?: (text: string) => void;
}

export function ProductSearch({
  products,
  stock,
  locationId,
  isLoading = false,
  onAddProduct,
  onSearch,
}: ProductSearchProps) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = query.trim();
      setDebouncedQuery(trimmed);
      onSearch?.(trimmed);
    }, 200);

    return () => clearTimeout(timer);
  }, [query, onSearch]);

  const stockByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of stock) {
      if (entry.locationId === locationId) {
        map.set(entry.productId, entry.quantity);
      }
    }
    return map;
  }, [stock, locationId]);

  const filteredProducts = useMemo(() => {
    const active = products.filter((product) => product.isActive);
    if (!debouncedQuery) return active;

    const lower = debouncedQuery.toLowerCase();
    return active.filter(
      (product) =>
        product.name.toLowerCase().includes(lower) ||
        product.sku.toLowerCase().includes(lower),
    );
  }, [products, debouncedQuery]);

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search product by name or SKU..."
          aria-label="Search products by name or SKU"
          className="pl-9"
        />
      </div>

      <div className="mt-3">
        {isLoading ? (
          <div className="space-y-2" role="status" aria-label="Loading products">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-14 animate-pulse rounded-lg bg-muted"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No products found
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {filteredProducts.map((product) => {
              const available = stockByProduct.get(product.id) ?? 0;
              return (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => onAddProduct(product)}
                    className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {product.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {product.sku} &middot; {formatQuantity(available)} in stock
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="text-sm font-semibold text-foreground">
                        {formatMoney(product.price)}
                      </span>
                      <span className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Plus className="size-4" aria-hidden="true" />
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

