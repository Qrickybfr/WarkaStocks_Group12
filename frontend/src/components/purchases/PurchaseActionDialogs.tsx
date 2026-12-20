"use client";

import { useMemo } from "react";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { normalizeProductName } from "@/components/products/ProductFormFields";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { formatQuantity } from "@/lib/formatters";
import type { PurchaseOrder } from "@/types/commerce";
import type { Product } from "@/types/inventory";

interface ReceiveConfirmDialogProps {
  order: PurchaseOrder | null;
  products: Product[];
  branchName?: string | null;
  isMultiBranch?: boolean;
  saving?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function ReceiveConfirmDialog({
  order,
  products,
  branchName = null,
  isMultiBranch = false,
  saving = false,
  error = null,
  onClose,
  onConfirm,
}: ReceiveConfirmDialogProps) {
  const existingNames = useMemo(
    () => new Set(products.map((p) => normalizeProductName(p.name))),
    [products],
  );

  const count = order?.items.length ?? 0;
  const branchText =
    isMultiBranch && branchName ? ` (${branchName})` : "";

  return (
    <Dialog
      open={order !== null}
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
      title="Confirm received"
      description={`Mark this order as received? ${count} ${count === 1 ? "product" : "products"} will be added to stock${branchText}.`}
    >
      {order && (
        <div className="space-y-4">
          {error && <ErrorMessage message={error} />}

          <ul className="max-h-60 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-muted/20">
            {order.items.map((item, idx) => {
              const isExisting = existingNames.has(
                normalizeProductName(item.name),
              );
              return (
                <li
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {item.name}
                    </p>
                    <span
                      className={
                        isExisting
                          ? "mt-0.5 inline-flex rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info"
                          : "mt-0.5 inline-flex rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success"
                      }
                    >
                      {isExisting ? "Existing" : "New"}
                    </span>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-foreground">
                    {formatQuantity(item.quantityOrdered)} {item.unit}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={onClose}
            >
              Back
            </Button>
            <Button type="button" disabled={saving} onClick={onConfirm}>
              {saving ? "Saving..." : "Confirm received"}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

interface CancelOrderDialogProps {
  order: PurchaseOrder | null;
  saving?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: () => void;
}

export function CancelOrderDialog({
  order,
  saving = false,
  error = null,
  onClose,
  onConfirm,
}: CancelOrderDialogProps) {
  return (
    <Dialog
      open={order !== null}
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
      title="Cancel purchase order"
      description="Cancel this order? This cannot be undone."
    >
      <div className="space-y-4">
        {error && <ErrorMessage message={error} />}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={onClose}
          >
            Back
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={saving}
            onClick={onConfirm}
          >
            {saving ? "Saving..." : "Cancel order"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

