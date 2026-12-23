import { cn } from "@/lib/utils";
import type { PurchaseOrderStatus } from "@/types/commerce";

const STATUS_META: Record<
  PurchaseOrderStatus,
  { label: string; className: string }
> = {
  DRAFT: {
    label: "Pending",
    className: "bg-warning-soft text-warning",
  },
  ISSUED: {
    label: "Pending",
    className: "bg-warning-soft text-warning",
  },
  PENDING: {
    label: "Pending",
    className: "bg-warning-soft text-warning",
  },
  PARTIALLY_RECEIVED: {
    label: "Partially received",
    className: "bg-info-soft text-info",
  },
  RECEIVED: {
    label: "Received",
    className: "bg-success-soft text-success",
  },
  CANCELLED: {
    label: "Cancelled",
    className: "bg-danger-soft text-danger",
  },
};

export function PurchaseStatusBadge({
  status,
  className,
}: {
  status: PurchaseOrderStatus;
  className?: string;
}) {
  const meta = STATUS_META[status] ?? STATUS_META.PENDING;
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
