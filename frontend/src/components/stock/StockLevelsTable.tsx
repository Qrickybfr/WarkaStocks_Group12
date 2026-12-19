
import type { Product, StockLevel } from "@/types/inventory";
import type { Location } from "@/types/platform";
import { StockStatusBadge } from "./StockStatusBadge";

type StockLevelsTableProps = {
  stockLevels: StockLevel[];
  products: Product[];
  locations: Location[];
};

export function StockLevelsTable({
  stockLevels,
  products,
  locations,
}: StockLevelsTableProps) {
  if (stockLevels.length === 0) {
    return (
      <div className="rounded-lg border p-10 text-center">
        <h3 className="font-semibold">No stock records found</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Stock records will appear here when inventory is available.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[750px] text-left text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Product</th>
            <th className="px-4 py-3 font-medium">SKU</th>
            <th className="px-4 py-3 font-medium">Location</th>
            <th className="px-4 py-3 text-right font-medium">Quantity</th>
            <th className="px-4 py-3 text-right font-medium">Total stock</th>
            <th className="px-4 py-3 text-right font-medium">Reorder point</th>
            <th className="px-4 py-3 font-medium">Status</th>
          </tr>
        </thead>

        <tbody className="divide-y">
          {stockLevels.map((stock) => {
            const product = products.find(
              (item) => item.id === stock.productId
            );

            const location = locations.find(
              (item) => item.id === stock.locationId
            );

            if (!product) return null;

            const totalStock = stockLevels
              .filter((item) => item.productId === product.id)
              .reduce((sum, item) => sum + item.quantity, 0);

            return (
              <tr key={`${stock.productId}-${stock.locationId}`}>
                <td className="px-4 py-3 font-medium">{product.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{product.sku}</td>
                <td className="px-4 py-3">
                  {location?.name ?? "Unknown location"}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {stock.quantity} {product.unit}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {totalStock}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {product.reorderPoint}
                </td>
                <td className="px-4 py-3">
                  <StockStatusBadge
                    quantity={totalStock}
                    reorderPoint={product.reorderPoint}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
