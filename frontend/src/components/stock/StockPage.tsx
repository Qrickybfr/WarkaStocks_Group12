
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowDownUp,
  Package,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";

import { useProducts } from "@/lib/hooks/inventory/use-products";
import type { Role } from "@/types/platform";
import type { MovementType } from "@/types/inventory";

type StockPageProps = {
  role: Role | null;
};

type Tab = "levels" | "movements";

type StockLocation = {
  id: string;
  name: string;
};

type DemoMovement = {
  id: string;
  productId: string;
  locationId: string;
  type: MovementType;
  quantity: number;
  note: string;
  createdAt: string;
};

// Replace these demo locations with locations from your API
// when the backend integration is available.
const LOCATIONS: StockLocation[] = [
  { id: "loc-1", name: "Main Store" },
  { id: "loc-2", name: "Warehouse" },
];

// Temporary movement data for the frontend demonstration.
// Replace this with shared inventory movement data when available.
const DEMO_MOVEMENTS: DemoMovement[] = [
  {
    id: "movement-1",
    productId: "prod-1",
    locationId: "loc-1",
    type: "PURCHASE_RECEIPT",
    quantity: 20,
    note: "Initial stock received",
    createdAt: "2026-12-18T09:30:00",
  },
  {
    id: "movement-2",
    productId: "prod-2",
    locationId: "loc-2",
    type: "SALE",
    quantity: -5,
    note: "Items sold",
    createdAt: "2026-12-18T11:15:00",
  },
  {
    id: "movement-3",
    productId: "prod-3",
    locationId: "loc-1",
    type: "ADJUSTMENT",
    quantity: 3,
    note: "Physical stock count",
    createdAt: "2026-12-17T14:00:00",
  },
];

const MOVEMENT_LABELS: Record<MovementType, string> = {
  OPENING_IMPORT: "Opening import",
  PURCHASE_RECEIPT: "Purchase receipt",
  SALE: "Sale",
  TRANSFER_OUT: "Transfer out",
  TRANSFER_IN: "Transfer in",
  ADJUSTMENT: "Adjustment",
  DAMAGE: "Damage",
};

function formatDate(value: string) {
  return new Date(value).toLocaleString();
}

function getStockStatus(quantity: number, reorderPoint: number) {
  if (quantity <= 0) return "Out of stock";
  if (quantity <= reorderPoint) return "Low stock";
  return "In stock";
}

export function StockPage({ role }: StockPageProps) {
  const {
    products,
    stockLevels,
    isLoading,
    error,
    retry,
  } = useProducts();

  const [activeTab, setActiveTab] = useState<Tab>("levels");
  const [selectedLocation, setSelectedLocation] = useState("all");

  const canManageStock =
    role === "BUSINESS_ADMIN" || role === "STOREKEEPER";

  const canViewMovements = canManageStock;

  const productMap = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  );

  const stockRows = useMemo(() => {
    return stockLevels
      .filter((stock) =>
        selectedLocation === "all"
          ? true
          : stock.locationId === selectedLocation
      )
      .map((stock) => {
        const product = productMap.get(stock.productId);

        if (!product) return null;

        const totalStock = stockLevels
          .filter((item) => item.productId === product.id)
          .reduce((total, item) => total + item.quantity, 0);

        return {
          ...stock,
          product,
          totalStock,
          status: getStockStatus(
            totalStock,
            product.reorderPoint
          ),
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);
  }, [stockLevels, selectedLocation, productMap]);

  const visibleMovements = useMemo(() => {
    return DEMO_MOVEMENTS
      .filter((movement) =>
        selectedLocation === "all"
          ? true
          : movement.locationId === selectedLocation
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime()
      );
  }, [selectedLocation]);

  const lowStockCount = products.filter((product) => {
    const total = stockLevels
      .filter((stock) => stock.productId === product.id)
      .reduce((sum, stock) => sum + stock.quantity, 0);

    return total <= product.reorderPoint;
  }).length;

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
        <p className="mt-1 text-sm text-muted-foreground">
          {String(error)}
        </p>
        <button
          type="button"
          onClick={retry}
          className="mt-4 rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground"
        >
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Package className="h-6 w-6" />
            <h1 className="text-2xl font-bold tracking-tight">Stock</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor stock levels and inventory movements across your locations.
          </p>
        </div>

        {canManageStock && (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/stock/transfer"
              className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted"
            >
              <ArrowLeftRight className="h-4 w-4" />
              Transfer
            </Link>

            <Link
              href="/stock/adjust"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Adjust stock
            </Link>
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-sm text-muted-foreground">Products tracked</p>
          <p className="mt-2 text-2xl font-bold">{products.length}</p>
        </div>

        <div className="rounded-lg border bg-card p-4">
          <p className="text-sm text-muted-foreground">Low-stock products</p>
          <p className="mt-2 text-2xl font-bold">{lowStockCount}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2 border-b">
          <button
            type="button"
            onClick={() => setActiveTab("levels")}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${
              activeTab === "levels"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Stock levels
          </button>

          {canViewMovements && (
            <button
              type="button"
              onClick={() => setActiveTab("movements")}
              className={`border-b-2 px-3 py-2 text-sm font-medium ${
                activeTab === "movements"
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              Movements
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="stock-location"
            className="text-sm text-muted-foreground"
          >
            Location
          </label>
          <select
            id="stock-location"
            value={selectedLocation}
            onChange={(event) => setSelectedLocation(event.target.value)}
            className="h-9 min-w-40 rounded-md border bg-background px-3 text-sm"
          >
            <option value="all">All locations</option>
            {LOCATIONS.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeTab === "levels" && (
        <section className="overflow-hidden rounded-lg border">
          <div className="border-b p-4">
            <h2 className="font-semibold">Stock levels</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Current quantities for each product and location.
            </p>
          </div>

          {stockRows.length === 0 ? (
            <div className="p-10 text-center">
              <Package className="mx-auto h-8 w-8 text-muted-foreground" />
              <h3 className="mt-3 font-medium">No stock records found</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                There are no stock records for the selected location.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Product</th>
                    <th className="px-4 py-3 font-medium">SKU</th>
                    <th className="px-4 py-3 font-medium">Location</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Location quantity
                    </th>
                    <th className="px-4 py-3 text-right font-medium">
                      Total stock
                    </th>
                    <th className="px-4 py-3 text-right font-medium">
                      Reorder point
                    </th>
                    <th className="px-4 py-3 font-medium">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {stockRows.map((row) => {
                    const location = LOCATIONS.find(
                      (item) => item.id === row.locationId
                    );

                    return (
                      <tr key={`${row.productId}-${row.locationId}`}>
                        <td className="px-4 py-3 font-medium">
                          {row.product.name}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {row.product.sku}
                        </td>
                        <td className="px-4 py-3">
                          {location?.name ?? "Unknown location"}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {row.quantity} {row.product.unit}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {row.totalStock}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {row.product.reorderPoint}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${
                              row.status === "In stock"
                                ? "bg-green-100 text-green-700"
                                : row.status === "Low stock"
                                  ? "bg-amber-100 text-amber-700"
                                  : "bg-red-100 text-red-700"
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === "movements" && canViewMovements && (
        <section className="overflow-hidden rounded-lg border">
          <div className="border-b p-4">
            <div className="flex items-center gap-2">
              <ArrowDownUp className="h-5 w-5" />
              <h2 className="font-semibold">Stock movements</h2>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              A history of stock entering and leaving each location.
            </p>
          </div>

          {visibleMovements.length === 0 ? (
            <div className="p-10 text-center">
              <ArrowDownUp className="mx-auto h-8 w-8 text-muted-foreground" />
              <h3 className="mt-3 font-medium">No movements found</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                No movements are available for this location.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Date</th>
                    <th className="px-4 py-3 font-medium">Product</th>
                    <th className="px-4 py-3 font-medium">Location</th>
                    <th className="px-4 py-3 font-medium">Movement</th>
                    <th className="px-4 py-3 text-right font-medium">
                      Quantity
                    </th>
                    <th className="px-4 py-3 font-medium">Note</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {visibleMovements.map((movement) => {
                    const product = productMap.get(movement.productId);
                    const location = LOCATIONS.find(
                      (item) => item.id === movement.locationId
                    );

                    return (
                      <tr key={movement.id}>
                        <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                          {formatDate(movement.createdAt)}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          {product?.name ?? "Unknown product"}
                        </td>
                        <td className="px-4 py-3">
                          {location?.name ?? "Unknown location"}
                        </td>
                        <td className="px-4 py-3">
                          {MOVEMENT_LABELS[movement.type]}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-medium tabular-nums ${
                            movement.quantity < 0
                              ? "text-red-600"
                              : "text-green-600"
                          }`}
                        >
                          {movement.quantity > 0 ? "+" : ""}
                          {movement.quantity}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {movement.note || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
