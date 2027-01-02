
"use client";

import { useState } from "react";
import type { Product } from "@/types/inventory";
import type { Location } from "@/types/platform";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

type StockTransferFormProps = {
  products: Product[];
  locations: Location[];
  defaultFromLocationId?: string | null;
  lockedFromLocationId?: string | null;
  onSubmit: (data: {
    productId: string;
    fromLocationId: string;
    toLocationId: string;
    quantity: number;
    reason: string;
  }) => void | Promise<void>;
};

export function StockTransferForm({
  products,
  locations,
  defaultFromLocationId = null,
  lockedFromLocationId = null,
  onSubmit,
}: StockTransferFormProps) {
  const [productId, setProductId] = useState("");
  const [fromLocationId, setFromLocationId] = useState("");
  const [toLocationId, setToLocationId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const effectiveFromLocationId =
    lockedFromLocationId ??
    (fromLocationId && locations.some((l) => l.id === fromLocationId)
      ? fromLocationId
      : (locations.find((l) => l.id === defaultFromLocationId)?.id ??
        locations[0]?.id ??
        ""));

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const parsedQuantity = Number(quantity);

    if (!productId || !effectiveFromLocationId || !toLocationId) {
      setError("Please select a product and both branches.");
      return;
    }

    if (effectiveFromLocationId === toLocationId) {
      setError("Source and destination branches must be different.");
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }

    if (!reason.trim()) {
      setError("Please provide a reason for this transfer.");
      return;
    }

    setSubmitting(true);

    try {
      await onSubmit({
        productId,
        fromLocationId: effectiveFromLocationId,
        toLocationId,
        quantity: parsedQuantity,
        reason: reason.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transfer failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label className="mb-1 block text-sm font-medium">Product</label>
        <Select
          value={productId}
          onValueChange={setProductId}
          aria-label="Product"
        >
          <option value="">Select a product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} ({product.sku})
            </option>
          ))}
        </Select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">From branch</label>
        <Select
          value={effectiveFromLocationId}
          disabled={Boolean(lockedFromLocationId)}
          onValueChange={setFromLocationId}
          aria-label="From branch"
        >
          <option value="">Select source</option>
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">To branch</label>
        <Select
          value={toLocationId}
          onValueChange={setToLocationId}
          aria-label="To branch"
        >
          <option value="">Select destination</option>
          {locations
            .filter((location) => location.id !== effectiveFromLocationId)
            .map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
        </Select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">Quantity</label>
        <input
          type="number"
          min="1"
          step="1"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          placeholder="Enter quantity"
          required
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">
          Reason
        </label>
        <textarea
          aria-label="Reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="w-full rounded-md border bg-background p-3 text-sm"
          rows={3}
          placeholder="Why are you transferring this stock?"
        />
      </div>

      {error && (
        <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={submitting}>
        {submitting ? "Transferring..." : "Confirm transfer"}
      </Button>
    </form>
  );
}
