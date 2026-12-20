"use client";

import { useMemo, useState } from "react";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { formatQuantity } from "@/lib/formatters";
import type { PurchaseOrderItem } from "@/types/commerce";
import type { Product } from "@/types/inventory";
import type { Location } from "@/types/platform";

export interface ReceiveGoodsPayload {
  locationId: string;
  idempotencyKey: string;
  items: {
    productId: string;
    quantityReceived: number;
  }[];
}

interface ReceiveGoodsFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: PurchaseOrderItem[];
  products: Product[];
  locations: Location[];
  lockedLocationId?: string | null;
  isMultiBranch?: boolean;
  saving?: boolean;
  onReceive?: (payload: ReceiveGoodsPayload) => Promise<void> | void;
  onSuccess?: () => void;
}

export function ReceiveGoodsForm({
  open,
  onOpenChange,
  items,
  products,
  locations,
  lockedLocationId = null,
  isMultiBranch = false,
  saving = false,
  onReceive,
  onSuccess,
}: ReceiveGoodsFormProps) {
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const [locationId, setLocationId] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const effectiveLocationId =
    lockedLocationId ??
    (locationId && locations.some((l) => l.id === locationId)
      ? locationId
      : (locations[0]?.id ?? ""));

  const productNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const product of products) {
      map.set(product.id, product.name);
    }
    return map;
  }, [products]);

  const receivableItems = useMemo(
    () =>
      items
        .map((item) => ({
          ...item,
          remaining: Math.max(0, item.quantityOrdered - item.quantityReceived),
        }))
        .filter((item) => item.remaining > 0),
    [items],
  );

  function handleDialogOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setSubmitError(null);
      setQuantities({});
    }
    onOpenChange(nextOpen);
  }

  const validation = useMemo(() => {
    const rowErrors: Record<string, string> = {};
    let hasPositive = false;

    for (const item of receivableItems) {
      const raw = (quantities[item.productId] ?? String(item.remaining)).trim();
      const parsed = raw === "" ? 0 : Number(raw);
      if (!Number.isInteger(parsed) || parsed < 0) {
        rowErrors[item.productId] = "Enter a whole number of 0 or more";
      } else if (parsed > item.remaining) {
        rowErrors[item.productId] = "Cannot receive more than ordered";
      } else if (parsed > 0) {
        hasPositive = true;
      }
    }

    return {
      rowErrors,
      hasRowErrors: Object.keys(rowErrors).length > 0,
      hasPositive,
    };
  }, [receivableItems, quantities]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      !effectiveLocationId ||
      validation.hasRowErrors ||
      !validation.hasPositive ||
      submitting ||
      saving
    ) {
      return;
    }

    const payloadItems = receivableItems
      .map((item) => ({
        productId: item.productId,
        quantityReceived: Number.parseInt(
          (quantities[item.productId] ?? String(item.remaining)).trim() || "0",
          10,
        ),
      }))
      .filter((entry) => entry.quantityReceived > 0);

    setSubmitError(null);
    setSubmitting(true);
    try {
      await onReceive?.({
        locationId: effectiveLocationId,
        idempotencyKey,
        items: payloadItems,
      });
      setIdempotencyKey(crypto.randomUUID());
      setQuantities({});
      onSuccess?.();
      onOpenChange(false);
    } catch (error) {
      setSubmitError(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  }

  const isBusy = saving || submitting;
  const confirmDisabled =
    isBusy ||
    !effectiveLocationId ||
    validation.hasRowErrors ||
    !validation.hasPositive;

  return (
    <Dialog
      open={open}
      onOpenChange={handleDialogOpenChange}
      title="Receive goods"
      description="Enter quantities received now and select the destination location."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError && <ErrorMessage message={submitError} />}

        {isMultiBranch && (
          <div>
            <Label htmlFor="receive-location">Receiving branch</Label>
            <select
              id="receive-location"
              value={effectiveLocationId}
              disabled={Boolean(lockedLocationId)}
              onChange={(e) => setLocationId(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-75"
            >
              {locations.length === 0 ? (
                <option value="">No branches available</option>
              ) : (
                locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {receivableItems.map((item) => {
            const productName =
              productNameById.get(item.productId) ?? item.productId;
            const rowError = validation.rowErrors[item.productId];

            return (
              <div
                key={item.productId}
                className="rounded-lg border border-border bg-card p-3"
              >
                <p className="text-sm font-medium text-foreground">
                  {productName}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Ordered: {formatQuantity(item.quantityOrdered)} &middot;
                  Already received: {formatQuantity(item.quantityReceived)}
                </p>

                <div className="mt-2.5">
                  <Label htmlFor={`receive-qty-${item.productId}`}>
                    Receiving now
                  </Label>
                  <Input
                    id={`receive-qty-${item.productId}`}
                    type="number"
                    min={0}
                    max={item.remaining}
                    step={1}
                    inputMode="numeric"
                    value={quantities[item.productId] ?? String(item.remaining)}
                    onChange={(e) =>
                      setQuantities((prev) => ({
                        ...prev,
                        [item.productId]: e.target.value,
                      }))
                    }
                    aria-invalid={!!rowError}
                    className="mt-1"
                  />
                  {rowError && (
                    <p className="mt-1 text-xs text-danger" role="alert">
                      {rowError}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={confirmDisabled}>
            {isBusy ? "Saving..." : "Confirm receipt"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

