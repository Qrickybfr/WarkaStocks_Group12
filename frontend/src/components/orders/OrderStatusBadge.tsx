import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/types/commerce";

const STATUS_META: Record<OrderStatus, { label: string; className: string }> = {
  PENDING: {
    label: "Pending",
    className: "bg-warning-soft text-warning",
  },
  CONFIRMED: {
    label: "Confirmed",
    className: "bg-info-soft text-info",
  },
  COMPLETED: {
    label: "Completed",
    className: "bg-success-soft text-success",
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-danger-soft text-danger",
  },
};

export function OrderStatusBadge({
  status,
  className,
}: {
  status: OrderStatus;
  className?: string;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        meta.className,
        className,
      )}
    >
      {meta.label}
    </span>
  );
}
