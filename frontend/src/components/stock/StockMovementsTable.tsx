
import type { MovementType, Product, StockMovement } from "@/types/inventory";
import type { Location } from "@/types/platform";

type StockMovementsTableProps = {
  movements: StockMovement[];
  products: Product[];
  locations: Location[];
};

const LABELS: Record<MovementType, string> = {
  RECEIPT: "Purchase receipt",
  OPENING_IMPORT: "Opening import",
  PURCHASE_RECEIPT: "Purchase receipt",
  SALE: "Sale",
  SALE_CANCEL: "Sale cancelled",
  TRANSFER_OUT: "Transfer out",
  TRANSFER_IN: "Transfer in",
  ADJUSTMENT: "Adjustment",
  DAMAGE: "Damage",
};

export function StockMovementsTable({
  movements,
  products,
  locations,
}: StockMovementsTableProps) {
  if (movements.length === 0) {
    return (
      <div className="rounded-lg border p-10 text-center">
        <h3 className="font-semibold">No movements yet</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Stock transactions will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[700px] text-left text-sm">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">Date</th>
            <th className="px-4 py-3 font-medium">Product</th>
            <th className="px-4 py-3 font-medium">Location</th>
            <th className="px-4 py-3 font-medium">Type</th>
            <th className="px-4 py-3 text-right font-medium">Quantity</th>
            <th className="px-4 py-3 font-medium">Note</th>
          </tr>
        </thead>

        <tbody className="divide-y">
          {[...movements]
            .sort(
              (a, b) =>
                new Date(b.createdAt).getTime() -
                new Date(a.createdAt).getTime()
            )
            .map((movement) => {
              const product = products.find(
                (item) => item.id === movement.productId
              );

              const location = locations.find(
                (item) => item.id === movement.locationId
              );

              return (
                <tr key={movement.id}>
                  <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                    {new Date(movement.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {product?.name ?? "Unknown product"}
                  </td>
                  <td className="px-4 py-3">
                    {location?.name ?? "Unknown location"}
                  </td>
                  <td className="px-4 py-3">{LABELS[movement.type]}</td>
                  <td
                    className={`px-4 py-3 text-right font-medium ${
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
  );
}
