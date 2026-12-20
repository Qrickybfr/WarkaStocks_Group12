
"use client";

import { useState } from "react";
import type { Product } from "@/types/inventory";
import type { Location } from "@/types/platform";
import { Button } from "@/components/ui/button";

type StockAdjustmentFormProps = {
  products: Product[];
  locations: Location[];
  lockedLocationId?: string | null;
  isMultiBranch?: boolean;
  onSubmit: (data: {
    productId: string;
    locationId: string;
    quantity: number;
    type: "COUNT" | "DAMAGE";
    reason: string;
  }) => void;
};

export function StockAdjustmentForm({
  products,
  locations,
  lockedLocationId = null,
  isMultiBranch = false,
  onSubmit,
}: StockAdjustmentFormProps) {
  const [productId, setProductId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [type, setType] = useState<"COUNT" | "DAMAGE">("COUNT");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const effectiveLocationId =
    lockedLocationId ??
    (locationId && locations.some((l) => l.id === locationId)
      ? locationId
      : (locations[0]?.id ?? ""));

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const parsedQuantity = Number(quantity);

    if (!productId || !effectiveLocationId) {
      setError("Please select a product and branch.");
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      setError("Quantity must be a non-negative whole number.");
      return;
    }

    if (!reason.trim()) {
      setError("Please provide a reason for this adjustment.");
      return;
    }

    setSubmitting(true);

    try {
      onSubmit({
        productId,
        locationId: effectiveLocationId,
        quantity: parsedQuantity,
        type,
        reason: reason.trim(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Adjustment failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <label className="mb-1 block text-sm font-medium">Product</label>
        <select
          value={productId}
          onChange={(event) => setProductId(event.target.value)}
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          required
        >
          <option value="">Select product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} ({product.sku})
            </option>
          ))}
        </select>
      </div>

      {isMultiBranch && (
        <div>
          <label className="mb-1 block text-sm font-medium">Branch</label>
          <select
            value={effectiveLocationId}
            disabled={Boolean(lockedLocationId)}
            onChange={(event) => setLocationId(event.target.value)}
            className="h-10 w-full rounded-md border bg-background px-3 text-sm disabled:cursor-not-allowed disabled:opacity-75"
            required
          >
            <option value="">Select branch</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div>
        <label className="mb-1 block text-sm font-medium">
          Adjustment type
        </label>
        <select
          value={type}
          onChange={(event) => setType(event.target.value as "COUNT" | "DAMAGE")}
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
        >
          <option value="COUNT">Physical stock count</option>
          <option value="DAMAGE">Damaged stock</option>
        </select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">
          {type === "COUNT" ? "New actual quantity" : "Damaged quantity"}
        </label>
        <input
          type="number"
          min="0"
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
          Reason <span className="text-destructive">*</span>
        </label>
        <textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="w-full rounded-md border bg-background p-3 text-sm"
          rows={3}
          placeholder="Explain why this adjustment is necessary"
          required
        />
      </div>

      {error && (
        <p className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" disabled={submitting}>
        {submitting ? "Saving..." : "Save adjustment"}
      </Button>
    </form>
  );
}
