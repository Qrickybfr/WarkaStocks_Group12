"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  History,
  Package,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from "lucide-react";

import { StockHistoryChart } from "@/components/stock/StockHistoryChart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { canAccess } from "@/lib/permissions";
import { formatQuantity } from "@/lib/formatters";
import type { Location, Role } from "@/types/platform";

type StockPageProps = {
  role: Role | null;
};

type Tab = "levels" | "history";
type StockStatus = "OK" | "Low" | "Out";

export function getStockStatus(
  quantity: number,
  reorderPoint: number,
): StockStatus {
  if (quantity <= 0) return "Out";
  if (quantity <= reorderPoint) return "Low";
  return "OK";
}

function locationTypeLabel(location: Location): string {
  return location.type === "DEPOT" ? "Depot" : "Showroom";
}

function StatusBadge({ status }: { status: StockStatus }) {
  const styles =
    status === "OK"
      ? "bg-success-soft text-success"
      : status === "Low"
        ? "bg-warning-soft text-warning"
        : "bg-danger-soft text-danger";

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles}`}
    >
      {status}
    </span>
  );
}

export function StockPage({ role }: StockPageProps) {
  const { products, stockLevels, isLoading, error, retry } = useProducts();
  const {
    movements,
    isLoading: movementsLoading,
    error: movementsError,
    retry: retryMovements,
  } = useStock();
  const { branches, allLocations, mode } = useBranches();
  const isMultiBranch = mode === "multi";

  const [activeTab, setActiveTab] = useState<Tab>("levels");
  const [search, setSearch] = useState("");
  const [lowOrOutOnly, setLowOrOutOnly] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<string>("all");

  const effectiveLocation = isMultiBranch ? selectedLocation : "all";
  const selectedBranchName =
    isMultiBranch && effectiveLocation !== "all"
      ? (branches.find((b) => b.id === effectiveLocation)?.name ?? null)
      : null;

  const canManageStock = role === "BUSINESS_ADMIN" || role === "STOREKEEPER";
  const showByBranch = isMultiBranch && effectiveLocation === "all";
  const canOpenProducts = role ? canAccess(role, "/products") : false;

  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products],
  );

  const quantityAt = useMemo(() => {
    const byKey = new Map(
      stockLevels.map((s) => [`${s.productId}:${s.locationId}`, s.quantity]),
    );
    return (productId: string, locationId: string) =>
      byKey.get(`${productId}:${locationId}`) ?? 0;
  }, [stockLevels]);

  // A closed branch that still holds stock is shown, so the total adds up.
  const columns = allLocations.filter(
    (location) =>
      location.isActive !== false ||
      stockLevels.some((s) => s.locationId === location.id && s.quantity !== 0),
  );

  const stockRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    return activeProducts
      .map((product) => {
        const quantity = stockLevels
          .filter(
            (item) =>
              item.productId === product.id &&
              (effectiveLocation === "all" ||
                item.locationId === effectiveLocation),
          )
          .reduce((sum, item) => sum + item.quantity, 0);

        const status = getStockStatus(quantity, product.reorderPoint);
        return { product, quantity, status };
      })
      .filter((row) => {
        if (
          query &&
          !row.product.name.toLowerCase().includes(query) &&
          !row.product.sku.toLowerCase().includes(query)
        ) {
          return false;
        }
        if (lowOrOutOnly && row.status === "OK") {
          return false;
        }
        return true;
      });
  }, [activeProducts, stockLevels, effectiveLocation, search, lowOrOutOnly]);

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <RefreshCw className="h-4 w-4 animate-spin" />
          Loading stock...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6">
        <h2 className="font-semibold">Unable to load stock</h2>
        <p className="mt-1 text-sm text-muted-foreground">{String(error)}</p>
        <Button type="button" onClick={retry} className="mt-4">
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Package className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Stock</h1>
            {selectedBranchName && (
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-primary">
                {selectedBranchName}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Current quantities and stock history.
          </p>
        </div>

        {canManageStock && (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/stock/movements"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
            >
              <History className="h-4 w-4" />
              Movements
            </Link>
            {isMultiBranch && (
              <Link
                href="/stock/transfer"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-accent"
              >
                <ArrowLeftRight className="h-4 w-4" />
                Transfer
              </Link>
            )}

            <Link
              href="/stock/adjust"
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Adjust stock
            </Link>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 border-b border-border">
          <button
            type="button"
            onClick={() => setActiveTab("levels")}
            className={`min-h-11 cursor-pointer border-b-2 px-3 text-sm font-medium transition-colors ${
              activeTab === "levels"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Stock
          </button>

          {canManageStock && (
            <button
              type="button"
              onClick={() => setActiveTab("history")}
              className={`min-h-11 cursor-pointer border-b-2 px-3 text-sm font-medium transition-colors ${
                activeTab === "history"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              History
            </button>
          )}
        </div>

        {isMultiBranch && (
          <div className="w-full sm:w-52">
            <Select
              id="stock-location"
              value={effectiveLocation}
              onValueChange={setSelectedLocation}
              aria-label="Filter by branch"
              className="bg-card"
            >
              <option value="all">All branches</option>
              {branches.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {activeTab === "levels" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by product name or SKU..."
                aria-label="Search stock"
                className="h-11 bg-card pl-10"
              />
            </div>

            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-input bg-card px-3.5 text-sm whitespace-nowrap">
              <input
                type="checkbox"
                checked={lowOrOutOnly}
                onChange={(event) => setLowOrOutOnly(event.target.checked)}
                className="size-4 accent-primary"
              />
              Low or out of stock only
            </label>
          </div>

          {activeProducts.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center">
              <Package className="mx-auto h-8 w-8 text-muted-foreground" />
              <h3 className="mt-3 font-medium">
                No products yet. Add products first.
              </h3>
              {canOpenProducts && (
                <Link
                  href="/products"
                  className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
                >
                  Go to Products
                </Link>
              )}
            </div>
          ) : stockRows.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-10 text-center">
              <Package className="mx-auto h-8 w-8 text-muted-foreground" />
              <h3 className="mt-3 font-medium">No matching products</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Try changing your search or filter.
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setLowOrOutOnly(false);
                }}
                className="mt-4"
              >
                Clear filters
              </Button>
            </div>
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-xl border border-border bg-card sm:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-medium">Product</th>
                        {showByBranch &&
                          columns.map((branch) => (
                            <th
                              key={branch.id}
                              className="px-4 py-3 text-right font-medium"
                            >
                              <span className="block text-foreground">
                                {branch.name}
                              </span>
                              <span className="block text-xs font-normal">
                                {locationTypeLabel(branch)}
                              </span>
                            </th>
                          ))}
                        <th className="px-4 py-3 text-right font-medium">
                          {showByBranch ? "Total" : "Stock"}
                        </th>
                        <th className="px-4 py-3 text-right font-medium">
                          Status
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-border">
                      {stockRows.map(({ product, quantity, status }) => (
                        <tr key={product.id}>
                          <td className="px-4 py-3">
                            <div className="font-medium text-foreground">
                              {product.name}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {product.sku}
                            </div>
                          </td>
                          {showByBranch &&
                            columns.map((branch) => (
                              <td
                                key={branch.id}
                                className="px-4 py-3 text-right tabular-nums"
                              >
                                {formatQuantity(
                                  quantityAt(product.id, branch.id),
                                )}
                              </td>
                            ))}
                          <td className="px-4 py-3 text-right font-medium tabular-nums">
                            {formatQuantity(quantity)} {product.unit}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <StatusBadge status={status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-3 sm:hidden">
                {stockRows.map(({ product, quantity, status }) => (
                  <div
                    key={product.id}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {product.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {product.sku}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums">
                          {formatQuantity(quantity)} {product.unit}
                        </p>
                        <div className="mt-1">
                          <StatusBadge status={status} />
                        </div>
                      </div>
                    </div>
                    {showByBranch && (
                      <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-xs">
                        {columns.map((branch) => (
                          <div key={branch.id}>
                            <dt className="text-muted-foreground">
                              {branch.name} ({locationTypeLabel(branch)})
                            </dt>
                            <dd className="font-semibold tabular-nums">
                              {formatQuantity(
                                quantityAt(product.id, branch.id),
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === "history" && canManageStock && (
        <StockHistoryChart
          movements={movements}
          branchId={effectiveLocation}
          branchName={selectedBranchName}
          isMultiBranch={isMultiBranch}
          isLoading={movementsLoading}
          error={movementsError}
          onRetry={retryMovements}
        />
      )}
    </div>
  );
}
