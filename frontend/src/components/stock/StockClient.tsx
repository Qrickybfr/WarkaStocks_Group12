
"use client";

import { useMemo, useState } from "react";
import type {
  Product,
  StockLevel,
  StockMovement,
} from "@/types/inventory";
import type { Role } from "@/types/platform";

interface StockClientProps {
  role: Role;
}

const products: Product[] = [
  {
    id: "1",
    categoryId: "1",
    sku: "BEV-001",
    name: "Bottled Water",
    unit: "Piece",
    price: "25.00",
    costPrice: "18.00",
    reorderPoint: 20,
    leadTimeDays: 3,
    isActive: true,
  },
  {
    id: "2",
    categoryId: "2",
    sku: "FOOD-001",
    name: "Cooking Oil",
    unit: "Liter",
    price: "250.00",
    costPrice: "210.00",
    reorderPoint: 15,
    leadTimeDays: 5,
    isActive: true,
  },
  {
    id: "3",
    categoryId: "3",
    sku: "ELEC-001",
    name: "Calculator",
    unit: "Piece",
    price: "450.00",
    costPrice: "380.00",
    reorderPoint: 10,
    leadTimeDays: 7,
    isActive: true,
  },
];

const stockLevels: StockLevel[] = [
  { productId: "1", locationId: "1", quantity: 12 },
  { productId: "1", locationId: "2", quantity: 35 },
  { productId: "2", locationId: "1", quantity: 8 },
  { productId: "2", locationId: "2", quantity: 25 },
  { productId: "3", locationId: "1", quantity: 30 },
];

const locations = [
  { id: "1", name: "Main Store" },
  { id: "2", name: "Central Depot" },
];

const movements: StockMovement[] = [
  {
    id: "1",
    productId: "1",
    locationId: "1",
    type: "PURCHASE_RECEIPT",
    quantity: 20,
    note: "New stock received",
    createdAt: "2026-12-14T08:00:00Z",
  },
  {
    id: "2",
    productId: "2",
    locationId: "1",
    type: "SALE",
    quantity: -5,
    note: "Customer purchase",
    createdAt: "2026-12-14T09:00:00Z",
  },
  {
    id: "3",
    productId: "3",
    locationId: "1",
    type: "ADJUSTMENT",
    quantity: 3,
    note: "Stock correction",
    createdAt: "2026-12-14T10:00:00Z",
  },
];

export default function StockClient({ role }: StockClientProps) {
  const [activeTab, setActiveTab] = useState<"levels" | "movements">(
    "levels"
  );

  const [locationFilter, setLocationFilter] = useState("all");
  const [search, setSearch] = useState("");

  const canSeeMovements =
    role === "BUSINESS_ADMIN" || role === "STOREKEEPER";

  const filteredStock = useMemo(() => {
    return stockLevels.filter((stock) => {
      const product = products.find(
        (item) => item.id === stock.productId
      );

      const matchesSearch =
        product?.name.toLowerCase().includes(search.toLowerCase()) ||
        product?.sku.toLowerCase().includes(search.toLowerCase());

      const matchesLocation =
        locationFilter === "all" ||
        stock.locationId === locationFilter;

      return matchesSearch && matchesLocation;
    });
  }, [search, locationFilter]);

  const getProduct = (productId: string) =>
    products.find((product) => product.id === productId);

  const getLocation = (locationId: string) =>
    locations.find((location) => location.id === locationId);

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Stock</h1>
        <p className="text-sm text-gray-500">
          Monitor inventory levels across your locations.
        </p>
      </div>

      <div className="flex gap-2 border-b">
        <button
          onClick={() => setActiveTab("levels")}
          className={`border-b-2 px-4 py-2 ${
            activeTab === "levels"
              ? "border-blue-600 font-semibold text-blue-600"
              : "border-transparent text-gray-500"
          }`}
        >
          Stock Levels
        </button>

        {canSeeMovements && (
          <button
            onClick={() => setActiveTab("movements")}
            className={`border-b-2 px-4 py-2 ${
              activeTab === "movements"
                ? "border-blue-600 font-semibold text-blue-600"
                : "border-transparent text-gray-500"
            }`}
          >
            Stock Movements
          </button>
        )}
      </div>

      {activeTab === "levels" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="rounded-lg border p-2"
            />

            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="rounded-lg border p-2"
            >
              <option value="all">All locations</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-100">
                <tr>
                  <th className="p-3">SKU</th>
                  <th className="p-3">Product</th>
                  <th className="p-3">Location</th>
                  <th className="p-3">Quantity</th>
                  <th className="p-3">Reorder Point</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredStock.map((stock) => {
                  const product = getProduct(stock.productId);

                  if (!product) return null;

                  const isLowStock =
                    stock.quantity <= product.reorderPoint;

                  return (
                    <tr key={`${stock.productId}-${stock.locationId}`} className="border-t">
                      <td className="p-3">{product.sku}</td>
                      <td className="p-3">{product.name}</td>
                      <td className="p-3">
                        {getLocation(stock.locationId)?.name}
                      </td>
                      <td className="p-3">
                        {stock.quantity} {product.unit}
                      </td>
                      <td className="p-3">
                        {product.reorderPoint}
                      </td>
                      <td className="p-3">
                        <span
                          className={`rounded-full px-2 py-1 text-xs ${
                            isLowStock
                              ? "bg-red-100 text-red-700"
                              : "bg-green-100 text-green-700"
                          }`}
                        >
                          {isLowStock ? "Low Stock" : "In Stock"}
                        </span>
                      </td>
                    </tr>
                  );
                })}

                {filteredStock.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-gray-500">
                      No stock records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <p className="text-sm text-gray-500">
            Showing {filteredStock.length} stock records
          </p>
        </div>
      )}

      {activeTab === "movements" && canSeeMovements && (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-100">
              <tr>
                <th className="p-3">Product</th>
                <th className="p-3">Location</th>
                <th className="p-3">Movement Type</th>
                <th className="p-3">Quantity</th>
                <th className="p-3">Note</th>
                <th className="p-3">Date</th>
              </tr>
            </thead>

            <tbody>
              {movements.map((movement) => (
                <tr key={movement.id} className="border-t">
                  <td className="p-3">
                    {getProduct(movement.productId)?.name}
                  </td>
                  <td className="p-3">
                    {getLocation(movement.locationId)?.name}
                  </td>
                  <td className="p-3">
                    {movement.type.replaceAll("_", " ")}
                  </td>
                  <td className={`p-3 ${
                    movement.quantity < 0
                      ? "text-red-600"
                      : "text-green-600"
                  }`}>
                    {movement.quantity > 0 ? "+" : ""}
                    {movement.quantity}
                  </td>
                  <td className="p-3">{movement.note || "-"}</td>
                  <td className="p-3">
                    {new Date(movement.createdAt).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
