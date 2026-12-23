"use client";

import { useMemo, useState } from "react";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { normalizeProductName } from "@/components/products/ProductFormFields";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatQuantity } from "@/lib/formatters";
import type { PurchaseOrder } from "@/types/commerce";
import type { Product } from "@/types/inventory";

export interface ReceiveLineSelection {
  itemId: string;
  quantity: number;
}

interface ReceiveConfirmDialogProps {
  order: PurchaseOrder | null;
  products: Product[];
  branchName?: string | null;
  isMultiBranch?: boolean;
  saving?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (items: ReceiveLineSelection[]) => void;
}

function getLineRemaining(item: PurchaseOrder["items"][number]): number {
  return Math.max(0, item.quantityOrdered - (item.quantityReceived ?? 0));
}

function ReceiveConfirmDialogBody({
  order,
  products,
  branchName,
  isMultiBranch,
  saving,
  error,
  onClose,
  onConfirm,
}: Omit<ReceiveConfirmDialogProps, "order"> & { order: PurchaseOrder }) {
  const existingNames = useMemo(
    () => new Set(products.map((p) => normalizeProductName(p.name))),
    [products],
  );

  const [quantities, setQuantities] = useState<Record<number, string>>(() => {
    const initial: Record<number, string> = {};
    order.items.forEach((item, idx) => {
      initial[idx] = String(getLineRemaining(item));
    });
    return initial;
  });
  const [validationError, setValidationError] = useState<string | null>(null);

  const branchText = isMultiBranch && branchName ? ` (${branchName})` : "";
  const count = order.items.length;

  function handleConfirmClick() {
    setValidationError(null);
    const selected: ReceiveLineSelection[] = [];

    for (let idx = 0; idx < order.items.length; idx++) {
      const item = order.items[idx];
      const remaining = getLineRemaining(item);
      if (remaining === 0) continue;

      const raw = (quantities[idx] ?? "").trim();
      const parsed = raw === "" ? 0 : Number(raw);

      if (!Number.isInteger(parsed) || parsed < 0 || parsed > remaining) {
        setValidationError(
          `Quantity for ${item.name} must be a whole number from 0 to ${remaining}.`,
        );
        return;
      }

      if (parsed > 0) {
        selected.push({
          itemId: item.id ?? item.productId ?? String(idx),
          quantity: parsed,
        });
      }
    }

    if (selected.length === 0) {
      setValidationError("Enter a quantity above 0 for at least one item.");
      return;
    }

    onConfirm(selected);
  }

  const displayedError = validationError ?? error;

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Enter received quantities for {count} {count === 1 ? "item" : "items"}
        {branchText}. Leave 0 for items not yet delivered.
      </p>

      {displayedError && <ErrorMessage message={displayedError} />}

      <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-muted/20">
        {order.items.map((item, idx) => {
          const isExisting = existingNames.has(normalizeProductName(item.name));
          const remaining = getLineRemaining(item);
          return (
            <li
              key={item.id ?? `${item.name}-${idx}`}
              className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-foreground">
                  {item.name}
                </p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span
                    className={
                      isExisting
                        ? "inline-flex rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info"
                        : "inline-flex rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success"
                    }
                  >
                    {isExisting ? "Existing" : "New"}
                  </span>
                  <span>
                    Remaining: {formatQuantity(remaining)} /{" "}
                    {formatQuantity(item.quantityOrdered)} {item.unit}
                  </span>
                </div>
              </div>
              <Input
                type="number"
                min={0}
                max={remaining}
                step={1}
                disabled={saving || remaining === 0}
                aria-label={`Receive quantity for ${item.name}`}
                value={quantities[idx] ?? "0"}
                onChange={(e) => {
                  setValidationError(null);
                  setQuantities((prev) => ({
                    ...prev,
                    [idx]: e.target.value,
                  }));
                }}
                onWheel={(e) => e.currentTarget.blur()}
                className="h-9 w-24 shrink-0 text-right tabular-nums"
              />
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
        <Button type="button" disabled={saving} onClick={handleConfirmClick}>
          {saving ? "Saving..." : "Confirm received"}
        </Button>
      </div>
    </div>
  );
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
  const count = order?.items.length ?? 0;
  const branchText = isMultiBranch && branchName ? ` (${branchName})` : "";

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
        <ReceiveConfirmDialogBody
          key={order.id}
          order={order}
          products={products}
          branchName={branchName}
          isMultiBranch={isMultiBranch}
          saving={saving}
          error={error}
          onClose={onClose}
          onConfirm={onConfirm}
        />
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
