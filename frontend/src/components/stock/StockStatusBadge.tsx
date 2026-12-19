
type StockStatusBadgeProps = {
  quantity: number;
  reorderPoint: number;
};

export function StockStatusBadge({
  quantity,
  reorderPoint,
}: StockStatusBadgeProps) {
  let label = "In stock";
  let styles = "bg-green-100 text-green-700";

  if (quantity <= 0) {
    label = "Out of stock";
    styles = "bg-red-100 text-red-700";
  } else if (quantity <= reorderPoint) {
    label = "Low stock";
    styles = "bg-amber-100 text-amber-700";
  }

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium ${styles}`}
    >
      {label}
    </span>
  );
}
