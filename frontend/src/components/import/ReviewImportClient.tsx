"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Plus, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/errors";
import { formatMoney } from "@/lib/formatters";
import {
  IMPORT_UNITS,
  useConfirmImport,
  useStockImport,
  type ConfirmImportRow,
  type ExtractedRow,
} from "@/lib/hooks/inventory/use-import";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import type { Product } from "@/types/inventory";

const LOW_CONFIDENCE = 0.7;
const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;

interface ReviewRow {
  id: string;
  /** Text read from the photo; empty for a row typed by hand. */
  rawName: string;
  confidence: number;
  action: "UPDATE" | "CREATE";
  productId: string;
  name: string;
  sku: string;
  unit: string;
  price: string;
  costPrice: string;
  quantity: string;
  /** A sale written on the list. It is not saved unless the user adds it. */
  leftOut: boolean;
}

function toReviewRow(row: ExtractedRow): ReviewRow {
  return {
    id: crypto.randomUUID(),
    rawName: row.rawName,
    confidence: row.confidence,
    action: row.matchedProductId ? "UPDATE" : "CREATE",
    productId: row.matchedProductId ?? "",
    name: row.rawName,
    sku: row.sku ?? "",
    unit: row.unit,
    price: row.sellingPrice ?? "",
    costPrice: row.costPrice ?? "",
    quantity: row.quantity === null ? "" : String(row.quantity),
    leftOut: row.sold ?? false,
  };
}

function blankRow(): ReviewRow {
  return {
    id: crypto.randomUUID(),
    rawName: "",
    confidence: 1,
    action: "UPDATE",
    productId: "",
    name: "",
    sku: "",
    unit: "pcs",
    price: "",
    costPrice: "",
    quantity: "",
    leftOut: false,
  };
}

/** What is wrong with a row, or null when it can be saved. */
function findProblem(row: ReviewRow, rows: ReviewRow[]): string | null {
  const minimum = row.action === "UPDATE" ? 1 : 0;
  if (!/^\d+$/.test(row.quantity.trim()) || Number(row.quantity) < minimum) {
    return `Enter a whole quantity of ${minimum} or more.`;
  }
  if (row.action === "UPDATE") {
    if (!row.productId) return "Choose the existing product.";
    if (
      rows.some(
        (other) =>
          other.id !== row.id &&
          other.action === "UPDATE" &&
          other.productId === row.productId,
      )
    ) {
      return "This product is in another row. Combine the two rows.";
    }
    return null;
  }
  if (!row.name.trim()) return "Enter the product name.";
  if (!row.sku.trim()) return "Enter an SKU for the new product.";
  if (
    rows.some(
      (other) =>
        other.id !== row.id &&
        other.action === "CREATE" &&
        other.sku.trim().toLowerCase() === row.sku.trim().toLowerCase(),
    )
  ) {
    return "This SKU is in another row.";
  }
  if (!MONEY_RE.test(row.price.trim()) || !MONEY_RE.test(row.costPrice.trim())) {
    return "Enter a selling price and a cost price, such as 1250.00.";
  }
  return null;
}

function toPayloadRow(row: ReviewRow): ConfirmImportRow {
  const quantity = Number(row.quantity);
  if (row.action === "UPDATE") {
    return { action: "UPDATE", productId: row.productId, quantity };
  }
  return {
    action: "CREATE",
    name: row.name.trim(),
    sku: row.sku.trim(),
    unit: row.unit,
    price: row.price.trim(),
    costPrice: row.costPrice.trim(),
    quantity,
  };
}

export function ReviewImportClient({
  importId,
  doneHref,
}: {
  /** null when the rows are typed by hand. */
  importId: string | null;
  doneHref: string;
}) {
  const draftQuery = useStockImport(importId);
  // Once saved here, the form stays open to show the result.
  const [savedHere, setSavedHere] = useState(false);

  if (importId && draftQuery.isLoading) {
    return <LoadingState message="Loading imported rows..." />;
  }
  if (importId && draftQuery.isError) {
    return (
      <ErrorState
        title="Unable to load this import"
        description={getErrorMessage(draftQuery.error)}
        onRetry={() => void draftQuery.refetch()}
      />
    );
  }
  if (draftQuery.data?.status === "CONFIRMED" && !savedHere) {
    return (
      <EmptyState
        title="Already imported"
        description="These rows were saved to stock before."
        action={
          <Link href="/ai/import" className="text-sm font-semibold text-primary underline">
            Import another list
          </Link>
        }
      />
    );
  }

  return (
    <ReviewForm
      key={importId ?? "manual"}
      importId={importId}
      doneHref={doneHref}
      onSaved={() => setSavedHere(true)}
      initialRows={
        draftQuery.data ? draftQuery.data.rows.map(toReviewRow) : [blankRow()]
      }
    />
  );
}

function ReviewForm({
  importId,
  doneHref,
  onSaved,
  initialRows,
}: {
  importId: string | null;
  doneHref: string;
  onSaved: () => void;
  initialRows: ReviewRow[];
}) {
  const router = useRouter();
  const { products } = useProducts();
  const { branches, currentBranchId, currentBranch, defaultBranchId, canChooseBranch } =
    useBranches();
  const confirmImport = useConfirmImport(onSaved);

  const [rows, setRows] = useState(initialRows);
  const [branchOverride, setBranchOverride] = useState("");
  const [showProblems, setShowProblems] = useState(false);
  const [error, setError] = useState("");
  const locationId = branchOverride || currentBranchId || defaultBranchId || "";

  const activeProducts = products.filter((p) => p.isActive !== false);
  const rowsToSave = rows.filter((row) => !row.leftOut);
  const problems = new Map(
    rowsToSave.map((row) => [row.id, findProblem(row, rowsToSave)]),
  );

  function updateRow(id: string, patch: Partial<ReviewRow>) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  }

  async function confirmRows() {
    setError("");
    if (!locationId) {
      setError("Choose the branch that holds this stock.");
      return;
    }
    if (rowsToSave.some((row) => problems.get(row.id))) {
      setShowProblems(true);
      setError("Some rows need fixing. Nothing has been saved.");
      return;
    }
    try {
      await confirmImport.mutateAsync({
        ...(importId ? { importId } : {}),
        locationId,
        rows: rowsToSave.map(toPayloadRow),
      });
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }

  if (confirmImport.data) {
    const { createdProducts, updatedProducts, unitsAdded } = confirmImport.data;
    return (
      <div className="mx-auto max-w-lg space-y-4 rounded-2xl border border-border bg-card p-8 text-center">
        <CheckCircle2 className="mx-auto size-10 text-success" aria-hidden="true" />
        <h1 className="text-xl font-bold">Stock imported</h1>
        <p role="status" className="text-sm text-muted-foreground">
          {unitsAdded} units added: {updatedProducts} existing and{" "}
          {createdProducts} new products.
        </p>
        <div className="flex justify-center gap-3">
          <Button type="button" onClick={() => router.push(doneHref)}>
            Done
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push("/ai/import")}
          >
            Import another list
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-24">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            {importId ? "Check the rows from your photo" : "Enter stock rows"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quantities are added to what the branch already has. Nothing is saved
            until you confirm.
          </p>
        </div>
        <div className="w-full sm:w-60">
          <Label htmlFor="import-branch">Branch</Label>
          {canChooseBranch ? (
            <Select
              id="import-branch"
              value={locationId}
              onValueChange={setBranchOverride}
              className="mt-1.5"
              options={branches.map((b) => ({ value: b.id, label: b.name }))}
            />
          ) : (
            <p id="import-branch" className="mt-1.5 text-sm font-medium">
              {currentBranch?.name ??
                branches.find((b) => b.id === locationId)?.name ??
                "—"}
            </p>
          )}
        </div>
      </div>

      {error && (
        <p
          className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      )}

      {rows.length === 0 ? (
        <EmptyState title="No rows" description="Add a row to continue." />
      ) : (
        <ul className="space-y-3">
          {rows.map((row, index) =>
            row.leftOut ? (
              <LeftOutRow
                key={row.id}
                row={row}
                number={index + 1}
                onAdd={() => updateRow(row.id, { leftOut: false })}
              />
            ) : (
              <ReviewRowCard
                key={row.id}
                row={row}
                number={index + 1}
                products={activeProducts}
                problem={showProblems ? (problems.get(row.id) ?? null) : null}
                onChange={(patch) => updateRow(row.id, patch)}
                onRemove={() =>
                  setRows((current) => current.filter((r) => r.id !== row.id))
                }
              />
            ),
          )}
        </ul>
      )}

      <Button
        type="button"
        variant="outline"
        onClick={() => setRows((current) => [...current, blankRow()])}
      >
        <Plus className="size-4" />
        Add row
      </Button>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 p-3 backdrop-blur lg:left-60">
        <div className="mx-auto flex max-w-7xl justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={confirmImport.isPending}
            onClick={() => router.push("/ai/import")}
          >
            Discard
          </Button>
          <Button
            type="button"
            disabled={rowsToSave.length === 0 || confirmImport.isPending}
            onClick={() => void confirmRows()}
          >
            {confirmImport.isPending
              ? "Saving..."
              : `Confirm ${rowsToSave.length} ${rowsToSave.length === 1 ? "row" : "rows"}`}
          </Button>
        </div>
      </div>
    </div>
  );
}

function LeftOutRow({
  row,
  number,
  onAdd,
}: {
  row: ReviewRow;
  number: number;
  onAdd: () => void;
}) {
  return (
    <li
      aria-label={`Row ${number}`}
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed bg-muted/40 p-4 text-sm"
    >
      <div>
        <p>
          <span className="font-semibold">Row {number}</span>{" "}
          <span className="text-muted-foreground">
            Read as “{row.rawName}”{row.quantity && `, ${row.quantity} ${row.unit}`}
            {row.price && `, sold for ${formatMoney(row.price)} each`}
          </span>
        </p>
        <p className="mt-1 text-warning">
          This line looks like a sale, so it will not be added to stock.
        </p>
      </div>
      <Button type="button" variant="outline" onClick={onAdd}>
        Add to stock anyway
      </Button>
    </li>
  );
}

function ReviewRowCard({
  row,
  number,
  products,
  problem,
  onChange,
  onRemove,
}: {
  row: ReviewRow;
  number: number;
  products: Product[];
  problem: string | null;
  onChange: (patch: Partial<ReviewRow>) => void;
  onRemove: () => void;
}) {
  const field = (name: string) => `import-${row.id}-${name}`;
  const lowConfidence = row.confidence < LOW_CONFIDENCE;
  const unitOptions = [...new Set([...IMPORT_UNITS, row.unit])];

  return (
    <li
      aria-label={`Row ${number}`}
      className={
        problem
          ? "rounded-xl border border-destructive/60 bg-card p-4"
          : "rounded-xl border bg-card p-4"
      }
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Row {number}</span>
          {row.rawName && (
            <span className="truncate text-muted-foreground">
              Read as “{row.rawName}”
            </span>
          )}
          {lowConfidence && (
            <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning">
              Hard to read, please check
            </span>
          )}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={`Delete row ${number}`}
          onClick={onRemove}
        >
          <Trash2 className="size-4 text-destructive" />
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor={field("action")}>Save as</Label>
          <Select
            id={field("action")}
            className="mt-1.5"
            value={row.action}
            onValueChange={(value) =>
              onChange({ action: value as ReviewRow["action"] })
            }
            options={[
              { value: "UPDATE", label: "Existing product" },
              { value: "CREATE", label: "New product" },
            ]}
          />
        </div>
        <div>
          <Label htmlFor={field("quantity")}>Quantity to add</Label>
          <Input
            id={field("quantity")}
            className="mt-1.5"
            type="number"
            min={0}
            step={1}
            value={row.quantity}
            placeholder={row.rawName ? "Could not be read" : undefined}
            onChange={(event) => onChange({ quantity: event.target.value })}
          />
        </div>

        {row.action === "UPDATE" ? (
          <div className="sm:col-span-2">
            <Label htmlFor={field("product")}>Product</Label>
            <Select
              id={field("product")}
              className="mt-1.5"
              value={row.productId}
              onValueChange={(value) => onChange({ productId: value })}
              options={[
                { value: "", label: "Choose product" },
                ...products.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.sku})`,
                })),
              ]}
            />
            {(row.costPrice || row.price) && (
              <p className="mt-1.5 text-xs text-muted-foreground">
                On the list:{" "}
                {[
                  row.costPrice && `cost ${formatMoney(row.costPrice)}`,
                  row.price && `selling price ${formatMoney(row.price)}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
                . Importing does not change this product&apos;s saved prices.
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="sm:col-span-2">
              <Label htmlFor={field("name")}>Product name</Label>
              <Input
                id={field("name")}
                className="mt-1.5"
                value={row.name}
                onChange={(event) => onChange({ name: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor={field("sku")}>SKU</Label>
              <Input
                id={field("sku")}
                className="mt-1.5"
                value={row.sku}
                onChange={(event) => onChange({ sku: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor={field("unit")}>Unit</Label>
              <Select
                id={field("unit")}
                className="mt-1.5"
                value={row.unit}
                onValueChange={(value) => onChange({ unit: value })}
                options={unitOptions.map((unit) => ({ value: unit, label: unit }))}
              />
            </div>
            <div>
              <Label htmlFor={field("price")}>Selling price (ETB)</Label>
              <Input
                id={field("price")}
                className="mt-1.5"
                inputMode="decimal"
                value={row.price}
                onChange={(event) => onChange({ price: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor={field("cost")}>Cost price (ETB)</Label>
              <Input
                id={field("cost")}
                className="mt-1.5"
                inputMode="decimal"
                value={row.costPrice}
                onChange={(event) => onChange({ costPrice: event.target.value })}
              />
            </div>
          </>
        )}
      </div>

      {problem && <p className="mt-3 text-sm text-destructive">{problem}</p>}
    </li>
  );
}
