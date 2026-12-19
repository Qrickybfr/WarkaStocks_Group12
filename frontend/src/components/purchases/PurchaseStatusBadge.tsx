import { cn } from "@/lib/utils";
import type { PurchaseOrderStatus } from "@/types/commerce";

const STATUS_META: Record<
  PurchaseOrderStatus,
  { label: string; className: string }
> = {
  DRAFT: {
    label: "Draft",
    className: "bg-muted text-muted-foreground",
  },
  ISSUED: {
    label: "Issued",
    className: "bg-info-soft text-info",
  },
  PARTIALLY_RECEIVED: {
    label: "Partially received",
    className: "bg-warning-soft text-warning",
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

