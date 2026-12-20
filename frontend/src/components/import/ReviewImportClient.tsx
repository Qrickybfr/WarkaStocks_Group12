"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/errors";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import type { ImportItem } from "@/types/inventory";

export function ReviewImportClient({ jobId }: { jobId: string }) {
  const router = useRouter();
  const { products, categories, addProduct } = useProducts();
  const { locations, adjustStock } = useStock();
  const [rows, setRows] = useState<ImportItem[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const saved = sessionStorage.getItem(`warka-import-${jobId}`);
    const timer = window.setTimeout(() => {
      if (saved) {
        setRows(JSON.parse(saved) as ImportItem[]);
      }
    }, 0);

    return () => window.clearTimeout(timer);
  }, [jobId]);

  function updateRow(id: string, patch: Partial<ImportItem>) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  }

  function addRow() {
    setRows((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        rawName: "",
        name: "",
        quantity: null,
        unit: "",
        matchedProductId: null,
        confidence: 1,
        action: "CREATE",
        sku: "",
        price: "",
        costPrice: "",
      },
    ]);
  }

  function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  async function confirmRows() {
    setError("");

    if (rows.length === 0) {
      setError("Add at least one row before confirming.");
      return;
    }

    for (const row of rows) {
      if (!row.name.trim() || !row.unit.trim() || row.quantity === null || row.quantity < 0) {
        setError("Every row needs a name, unit and a valid quantity.");
        return;
      }

      if (row.action === "CREATE") {
        if (!row.sku?.trim() || !row.price?.trim() || !row.costPrice?.trim()) {
          setError("New products need an SKU, selling price and cost price.");
          return;
        }
      }
    }

    const defaultLocation = locations[0];
    setSaving(true);
    try {
      for (const row of rows) {
        const qty = row.quantity ?? 0;
        if (row.action === "CREATE") {
          const created = await addProduct({
            name: row.name.trim(),
            sku: row.sku?.trim() || "",
            unit: row.unit.trim(),
            price: row.price?.trim() || "0.00",
            costPrice: row.costPrice?.trim() || "0.00",
            reorderPoint: 5,
            leadTimeDays: 7,
            categoryId: categories[0]?.id ?? null,
          });
          if (qty > 0 && defaultLocation) {
            await adjustStock({
              productId: created.id,
              locationId: defaultLocation.id,
              quantity: qty,
              type: "COUNT",
              reason: "Manual stock import",
            });
          }
        } else {
          const matched =
            (row.matchedProductId
              ? products.find((p) => p.id === row.matchedProductId)
              : undefined) ??
            products.find(
              (p) => p.name.trim().toLowerCase() === row.name.trim().toLowerCase(),
            );
          if (!matched) {
            setError(`Could not find existing product "${row.name}". Choose "Create new product" instead.`);
            setSaving(false);
            return;
          }
          if (!defaultLocation) {
            setError("Add a location in Settings before updating stock.");
            setSaving(false);
            return;
          }
          await adjustStock({
            productId: matched.id,
            locationId: defaultLocation.id,
            quantity: qty,
            type: "COUNT",
            reason: "Manual stock import",
          });
        }
      }

      sessionStorage.removeItem(`warka-import-${jobId}`);
      router.push("/products");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const duplicateNames = rows
    .map((row) => row.name.trim().toLowerCase())
    .filter((name) => name && rows.filter((row) => row.name.trim().toLowerCase() === name).length > 1);

  return (
    <div className="space-y-6 p-4 pb-24 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Review imported rows</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Check and fix the rows before anything is saved.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={addRow}>
          <Plus className="size-4" />
          Add row
        </Button>
      </div>

      {error && (
        <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {rows.length === 0 ? (
        <div className="rounded-xl border p-10 text-center">
          <p className="font-medium">No imported rows</p>
          <p className="mt-1 text-sm text-muted-foreground">Add a row to continue.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => {
            const lowConfidence = row.confidence < 0.7;
            const duplicate = duplicateNames.includes(row.name.trim().toLowerCase());

            return (
              <div key={row.id} className="grid gap-3 rounded-xl border p-4 lg:grid-cols-[1.4fr_0.7fr_0.7fr_1fr_1.2fr_auto]">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Product name</label>
                  <Input
                    value={row.name}
                    onChange={(event) => updateRow(row.id, { name: event.target.value })}
                  />
                  {duplicate && (
                    <p className="text-xs text-amber-700">Possible duplicate</p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">Quantity</label>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={row.quantity ?? ""}
                    onChange={(event) =>
                      updateRow(row.id, {
                        quantity:
                          event.target.value === ""
                            ? null
                            : Number(event.target.value),
                      })
                    }
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">Unit</label>
                  <Input
                    value={row.unit}
                    onChange={(event) => updateRow(row.id, { unit: event.target.value })}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium">Match</label>
                  <select
                    value={row.action}
                    onChange={(event) =>
                      updateRow(row.id, {
                        action: event.target.value as "UPDATE" | "CREATE",
                      })
                    }
                    className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  >
                    <option value="UPDATE">Existing product</option>
                    <option value="CREATE">Create new product</option>
                  </select>
                  {lowConfidence && (
                    <span className="inline-flex rounded-full bg-red-100 px-2 py-1 text-xs font-medium text-red-700">
                      Low confidence
                    </span>
                  )}
                </div>

                {row.action === "CREATE" ? (
                  <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
                    <Input
                      aria-label="SKU"
                      placeholder="SKU"
                      value={row.sku ?? ""}
                      onChange={(event) => updateRow(row.id, { sku: event.target.value })}
                    />
                    <Input
                      aria-label="Selling price"
                      placeholder="Selling price"
                      type="number"
                      min="0"
                      value={row.price ?? ""}
                      onChange={(event) => updateRow(row.id, { price: event.target.value })}
                    />
                    <Input
                      aria-label="Cost price"
                      placeholder="Cost price"
                      type="number"
                      min="0"
                      value={row.costPrice ?? ""}
                      onChange={(event) => updateRow(row.id, { costPrice: event.target.value })}
                    />
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground lg:self-center">
                    Existing product match
                  </div>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${row.name || "row"}`}
                  onClick={() => removeRow(row.id)}
                  className="justify-self-end"
                >
                  <Trash2 className="size-4 text-destructive" />
                </Button>
              </div>
            );
          })}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => router.push("/ai/import")}>
            Reject
          </Button>
          <Button type="button" disabled={rows.length === 0 || saving} onClick={() => void confirmRows()}>
            {saving ? "Saving..." : `Confirm ${rows.length} rows`}
          </Button>
        </div>
      </div>
    </div>
  );
}
