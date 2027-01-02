"use client";

import { useMemo, useState } from "react";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { normalizeProductName } from "@/components/products/ProductFormFields";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatQuantity } from "@/lib/formatters";
import type { PurchaseOrder } from "@/types/commerce";
import type { Product } from "@/types/inventory";

export interface ReceiveLineSelection {
  itemId: string;
  /** Good units, added to stock. */
  quantity: number;
  damagedQuantity: number;
  extraQuantity: number;
}

const PROBLEM_FIELDS = [
  { key: "damaged", label: "Damaged" },
  { key: "extra", label: "Extra" },
] as const;

/** An empty box counts as 0; anything but a whole number gives null. */
function toWholeNumber(raw: string | undefined): number | null {
  const text = (raw ?? "").trim();
  if (text === "") return 0;
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 ? value : null;
}

interface ReceiveConfirmDialogProps {
  order: PurchaseOrder | null;
  products: Product[];
  branchName?: string | null;
  isMultiBranch?: boolean;
  saving?: boolean;
  error?: string | null;
  onClose: () => void;
  onConfirm: (items: ReceiveLineSelection[], note: string) => void;
}

export function getLineRemaining(item: PurchaseOrder["items"][number]): number {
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
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);

  const branchText = isMultiBranch && branchName ? ` (${branchName})` : "";
  const count = order.items.length;

  function handleConfirmClick() {
    setValidationError(null);
    const selected: ReceiveLineSelection[] = [];

    for (let idx = 0; idx < order.items.length; idx++) {
      const item = order.items[idx];
      const remaining = getLineRemaining(item);
      const parsed = toWholeNumber(quantities[idx]);
      const damaged = toWholeNumber(problems[`${idx}-damaged`]);
      const extra = toWholeNumber(problems[`${idx}-extra`]);

      if (parsed === null || parsed > remaining) {
        setValidationError(
          `Quantity for ${item.name} must be a whole number from 0 to ${remaining}.`,
        );
        return;
      }

      if (damaged === null || extra === null) {
        setValidationError(
          `Damaged and extra for ${item.name} must be whole numbers, 0 or more.`,
        );
        return;
      }

      if (parsed + damaged + extra > 0) {
        selected.push({
          itemId: item.id ?? item.productId ?? String(idx),
          quantity: parsed,
          damagedQuantity: damaged,
          extraQuantity: extra,
        });
      }
    }

    if (selected.length === 0) {
      setValidationError("Enter a quantity above 0 for at least one item.");
      return;
    }

    onConfirm(selected, note.trim());
  }

  const displayedError = validationError ?? error;

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Enter received quantities for {count} {count === 1 ? "item" : "items"}
        {branchText}. Leave 0 for items not yet delivered. Only good units are
        added to stock; damaged and extra units are recorded for the owner.
      </p>

      {displayedError && <ErrorMessage message={displayedError} />}

      <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-muted/20">
        {order.items.map((item, idx) => {
          const isExisting = existingNames.has(normalizeProductName(item.name));
          const remaining = getLineRemaining(item);
          return (
            <li
              key={item.id ?? `${item.name}-${idx}`}
              className="space-y-2 px-3 py-3 text-sm"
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
              <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-xs text-muted-foreground">
              <span>Good</span>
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
                className="h-10 text-right tabular-nums"
              />
              </label>
              {PROBLEM_FIELDS.map(({ key, label }) => (
                <label
                  key={key}
                  className="space-y-1 text-xs text-muted-foreground"
                >
                  <span>{label}</span>
                  <Input
                    type="number"
                    min={0}
                    step={1}
                    disabled={saving}
                    placeholder="0"
                    aria-label={`${label} quantity for ${item.name}`}
                    value={problems[`${idx}-${key}`] ?? ""}
                    onChange={(e) => {
                      setValidationError(null);
                      setProblems((prev) => ({
                        ...prev,
                        [`${idx}-${key}`]: e.target.value,
                      }));
                    }}
                    onWheel={(e) => e.currentTarget.blur()}
                    className="h-10 text-right tabular-nums"
                  />
                </label>
              ))}
              </div>
            </li>
          );
        })}
      </ul>

      <div>
        <Label htmlFor="delivery-note">Delivery note (optional)</Label>
        <textarea
          id="delivery-note"
          rows={2}
          maxLength={500}
          disabled={saving}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Why goods are missing, damaged or extra"
          className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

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
      description={`Check what arrived against the order: ${count} ${count === 1 ? "product" : "products"}${branchText}.`}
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
