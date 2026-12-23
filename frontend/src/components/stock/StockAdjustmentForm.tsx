
"use client";

import { useState } from "react";
import { getErrorMessage } from "@/lib/errors";
import type { Product } from "@/types/inventory";
import type { Location } from "@/types/platform";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

type StockAdjustmentFormProps = {
  products: Product[];
  locations: Location[];
  defaultLocationId?: string | null;
  lockedLocationId?: string | null;
  isMultiBranch?: boolean;
  getStock?: (productId: string, locationId: string) => number;
  onSubmit: (data: {
    productId: string;
    locationId: string;
    quantity: number;
    type: "COUNT" | "DAMAGE";
    reason: string;
  }) => void | Promise<void>;
};

export function StockAdjustmentForm({
  products,
  locations,
  defaultLocationId = null,
  lockedLocationId = null,
  isMultiBranch = false,
  getStock,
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
      : (defaultLocationId && locations.some((l) => l.id === defaultLocationId)
          ? defaultLocationId
          : (locations[0]?.id ?? "")));

  const selectedProduct = products.find((p) => p.id === productId) ?? null;
  const currentBranchStock =
    productId && effectiveLocationId && getStock
      ? getStock(productId, effectiveLocationId)
      : null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!productId || !effectiveLocationId) {
      setError("Please select a product and branch.");
      return;
    }

    if (quantity.trim() === "") {
      setError("Please enter a quantity.");
      return;
    }

    const parsedQuantity = Number(quantity);

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      setError("Quantity must be a non-negative whole number.");
      return;
    }

    if (type === "DAMAGE" && parsedQuantity < 1) {
      setError("Damaged quantity must be at least 1.");
      return;
    }

    if (
      type === "DAMAGE" &&
      currentBranchStock !== null &&
      parsedQuantity > currentBranchStock
    ) {
      setError(
        `Cannot record ${parsedQuantity} damaged when only ${currentBranchStock} available in this branch.`,
      );
      return;
    }

    if (!reason.trim()) {
      setError("Please provide a reason for this adjustment.");
      return;
    }

    setSubmitting(true);

    try {
      await onSubmit({
        productId,
        locationId: effectiveLocationId,
        quantity: parsedQuantity,
        type,
        reason: reason.trim(),
      });
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : getErrorMessage(err),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div>
        <label className="mb-1 block text-sm font-medium">Product</label>
        <Select
          value={productId}
          onValueChange={setProductId}
          aria-label="Product"
        >
          <option value="">Select product</option>
          {products.map((product) => (
            <option key={product.id} value={product.id}>
              {product.name} ({product.sku})
            </option>
          ))}
        </Select>
      </div>

      {isMultiBranch && (
        <div>
          <label className="mb-1 block text-sm font-medium">Branch</label>
          <Select
            value={effectiveLocationId}
            disabled={Boolean(lockedLocationId)}
            onValueChange={setLocationId}
            aria-label="Branch"
          >
            <option value="">Select branch</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </Select>
        </div>
      )}

      {selectedProduct && currentBranchStock !== null && (
        <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
          Current stock in{" "}
          {isMultiBranch
            ? (locations.find((l) => l.id === effectiveLocationId)?.name ??
              "this branch")
            : "stock"}
          :{" "}
          <span className="font-semibold text-foreground">
            {currentBranchStock} {selectedProduct.unit}
          </span>
        </p>
      )}

      <div>
        <label className="mb-1 block text-sm font-medium">
          Adjustment type
        </label>
        <Select
          value={type}
          onValueChange={(value) => setType(value as "COUNT" | "DAMAGE")}
          aria-label="Adjustment type"
        >
          <option value="COUNT">Physical stock count</option>
          <option value="DAMAGE">Damaged stock</option>
        </Select>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">
          {type === "COUNT" ? "New actual quantity" : "Damaged quantity"}
        </label>
        <input
          type="number"
          min={type === "DAMAGE" ? 1 : 0}
          step="1"
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          onWheel={(event) => event.currentTarget.blur()}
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
