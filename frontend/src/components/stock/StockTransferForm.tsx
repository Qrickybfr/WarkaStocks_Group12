
"use client";

import { useState } from "react";
import type { Product } from "@/types/inventory";
import type { Location } from "@/types/platform";
import { Button } from "@/components/ui/button";

type StockTransferFormProps = {
  products: Product[];
  locations: Location[];
  onSubmit: (data: {
    productId: string;
    fromLocationId: string;
    toLocationId: string;
    quantity: number;
    reason: string;
  }) => void;
};

export function StockTransferForm({
  products,
  locations,
  onSubmit,
}: StockTransferFormProps) {
  const [productId, setProductId] = useState("");
  const [fromLocationId, setFromLocationId] = useState("");
  const [toLocationId, setToLocationId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const parsedQuantity = Number(quantity);

    if (!productId || !fromLocationId || !toLocationId) {
      setError("Please select a product and both locations.");
      return;
    }

    if (fromLocationId === toLocationId) {
      setError("Source and destination locations must be different.");
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
      setError("Quantity must be a positive whole number.");
      return;
    }

    setSubmitting(true);

    try {
      onSubmit({
        productId,
        fromLocationId,
        toLocationId,
        quantity: parsedQuantity,
        reason,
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
        <select
          value={productId}
          onChange={(event) => setProductId(event.target.value)}
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          required
        >
          <option value="">Select a product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} ({product.sku})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">From location</label>
        <select
          value={fromLocationId}
          onChange={(event) => setFromLocationId(event.target.value)}
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          required
        >
          <option value="">Select source</option>
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">To location</label>
        <select
          value={toLocationId}
          onChange={(event) => setToLocationId(event.target.value)}
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          required
        >
          <option value="">Select destination</option>
          {locations
            .filter((location) => location.id !== fromLocationId)
            .map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
        </select>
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
          Reason (optional)
        </label>
        <textarea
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
