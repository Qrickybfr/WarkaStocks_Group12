
"use client";

import { useMemo, useState } from "react";
import type { Product, Category } from "@/types/inventory";
import type { Role } from "@/types/platform";

interface ProductsClientProps {
  role: Role;
}

const categories: Category[] = [
  { id: "1", name: "Beverages" },
  { id: "2", name: "Food" },
  { id: "3", name: "Electronics" },
];

const initialProducts: Product[] = [
  {
    id: "1",
    categoryId: "1",
    sku: "BEV-001",
    name: " bottled Water",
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
    isActive: false,
  },
];

export default function ProductsClient({ role }: ProductsClientProps) {
  const [products, setProducts] = useState(initialProducts);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const canManage =
    role === "BUSINESS_ADMIN" || role === "STOREKEEPER";

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      const matchesSearch =
        product.name.toLowerCase().includes(search.toLowerCase()) ||
        product.sku.toLowerCase().includes(search.toLowerCase());

      const matchesCategory =
        categoryFilter === "all" ||
        product.categoryId === categoryFilter;

      const matchesStock =
        !lowStockOnly || product.reorderPoint > 0;

      return matchesSearch && matchesCategory && matchesStock;
    });
  }, [products, search, categoryFilter, lowStockOnly]);

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Products</h1>
          <p className="text-sm text-gray-500">
            Manage your product catalogue.
          </p>
        </div>

        {canManage && (
          <button className="rounded-lg bg-blue-600 px-4 py-2 text-white">
            + Add Product
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name or SKU..."
          className="rounded-lg border p-2"
        />

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border p-2"
        >
          <option value="all">All categories</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
          />
          Low stock only
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-3">SKU</th>
              <th className="p-3">Product</th>
              <th className="p-3">Unit</th>
              <th className="p-3">Price</th>
              <th className="p-3">Stock</th>
              <th className="p-3">Status</th>
              {canManage && <th className="p-3">Actions</th>}
            </tr>
          </thead>

          <tbody>
            {filteredProducts.map((product) => (
              <tr key={product.id} className="border-t">
                <td className="p-3">{product.sku}</td>
                <td className="p-3">{product.name.trim()}</td>
                <td className="p-3">{product.unit}</td>
                <td className="p-3">
                  ETB {product.price}
                </td>
                <td className="p-3">
                  -
                </td>
                <td className="p-3">
                  {product.isActive ? "Active" : "Inactive"}
                </td>

                {canManage && (
                  <td className="p-3">
                    <button className="text-blue-600">
                      Edit
                    </button>
                  </td>
                )}
              </tr>
            ))}

            {filteredProducts.length === 0 && (
              <tr>
                <td
                  colSpan={canManage ? 7 : 6}
                  className="p-6 text-center text-gray-500"
                >
                  No products found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-sm text-gray-500">
        Showing {filteredProducts.length} products
      </p>
    </div>
  );
}
