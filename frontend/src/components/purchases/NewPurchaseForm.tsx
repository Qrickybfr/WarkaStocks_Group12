"use client";

import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { z } from "zod";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { lineTotal, sum } from "@/components/orders/cents";
import {
  ProductFormFields,
  normalizeProductName,
  productCoreSchema,
  type ProductFieldErrors,
  type ProductFieldValues,
} from "@/components/products/ProductFormFields";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/errors";
import { addisDateKey, formatMoney } from "@/lib/formatters";
import type {
  CreatePurchaseOrderInput,
  PurchaseOrder,
  Supplier,
} from "@/types/commerce";
import type { Category, Product } from "@/types/inventory";
import type { Location } from "@/types/platform";

export interface NewPurchasePayload extends CreatePurchaseOrderInput {
  supplierPhone?: string;
}

/** "draft" keeps the order private to edit; "issue" sends it to be delivered. */
export type PurchaseSaveAction = "draft" | "issue";

interface PurchaseItemDraft extends ProductFieldValues {
  key: string;
  quantityOrdered: string;
  matchedProductId?: string;
}

interface ItemFieldErrors extends ProductFieldErrors {
  quantityOrdered?: string;
}

export const poItemSchema = productCoreSchema.extend({
  quantityOrdered: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1"),
});

function addDaysIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + Math.max(0, days));
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createEmptyItem(): PurchaseItemDraft {
  return {
    key: crypto.randomUUID(),
    categoryId: "",
    sku: "",
    name: "",
    unit: "",
    price: "",
    costPrice: "",
    reorderPoint: 0,
    imageUrl: "",
    quantityOrdered: "1",
  };
}

function toItemDrafts(
  draft: PurchaseOrder | null,
  products: Product[],
): PurchaseItemDraft[] {
  if (!draft || draft.items.length === 0) return [createEmptyItem()];
  return draft.items.map((item) => {
    const product = products.find((p) => p.id === item.productId);
    return {
      key: crypto.randomUUID(),
      matchedProductId: product?.id,
      categoryId: product?.categoryId ?? "",
      sku: item.sku,
      name: item.name,
      unit: product?.unit ?? item.unit,
      price: product?.price ?? item.price,
      costPrice: item.unitCost,
      reorderPoint: product?.reorderPoint ?? 0,
      imageUrl: product?.imageUrl ?? "",
      quantityOrdered: String(item.quantityOrdered),
    };
  });
}

export interface NewPurchaseFormProps {
  /** A saved draft to change. */
  draft?: PurchaseOrder | null;
  suppliers?: Supplier[];
  products?: Product[];
  categories?: Category[];
  locations?: Location[];
  isMultiBranch?: boolean;
  defaultLocationId?: string | null;
  lockLocation?: boolean;
  saving?: boolean;
  onCreateCategory?: (name: string) => Promise<Category>;
  onSaveOrder?: (
    payload: NewPurchasePayload,
    action: PurchaseSaveAction,
  ) => Promise<void> | void;
}

export function NewPurchaseForm({
  draft = null,
  suppliers = [],
  products = [],
  categories = [],
  locations = [],
  isMultiBranch = false,
  defaultLocationId = null,
  lockLocation = false,
  saving = false,
  onCreateCategory,
  onSaveOrder,
}: NewPurchaseFormProps) {
  const [supplierName, setSupplierName] = useState<string>(
    draft?.supplierName ?? "",
  );
  const [supplierPhone, setSupplierPhone] = useState<string>(
    () => suppliers.find((s) => s.id === draft?.supplierId)?.phone ?? "",
  );
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [expectedAt, setExpectedAt] = useState<string>(
    addisDateKey(draft?.expectedAt),
  );
  const [locationId, setLocationId] = useState<string>(draft?.locationId ?? "");
  const [items, setItems] = useState<PurchaseItemDraft[]>(() =>
    toItemDrafts(draft, products),
  );

  const [supplierError, setSupplierError] = useState<string | undefined>();
  const [supplierPhoneError, setSupplierPhoneError] = useState<string | undefined>();
  const [itemErrors, setItemErrors] = useState<Record<string, ItemFieldErrors>>(
    {},
  );
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const effectiveLocationId = lockLocation
    ? (defaultLocationId ?? locations[0]?.id ?? "")
    : locationId && locations.some((l) => l.id === locationId)
      ? locationId
      : (defaultLocationId ?? locations[0]?.id ?? "");

  const productByNormalizedName = useMemo(() => {
    const map = new Map<string, Product>();
    for (const product of products) {
      map.set(normalizeProductName(product.name), product);
    }
    return map;
  }, [products]);

  const orderTotal = useMemo(() => {
    const totals = items.map((item) => {
      const qty = Number.parseInt(item.quantityOrdered || "0", 10);
      return lineTotal(
        item.costPrice || "0",
        Number.isFinite(qty) && qty > 0 ? qty : 0,
      );
    });
    return sum(totals);
  }, [items]);

  const filteredSuppliers = useMemo(() => {
    const q = supplierName.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter((s) => s.name.toLowerCase().includes(q));
  }, [suppliers, supplierName]);

  function handleSupplierInputChange(nextName: string) {
    setSupplierName(nextName);
    setSupplierError(undefined);
    const matched = suppliers.find(
      (s) => s.name.trim().toLowerCase() === nextName.trim().toLowerCase(),
    );
    if (matched) {
      setSupplierPhone(matched.phone ?? "");
      setSupplierPhoneError(undefined);
      setExpectedAt(addDaysIso(matched.leadTimeDays));
    }
  }

  function handleSelectSupplier(supplier: Supplier) {
    setSupplierName(supplier.name);
    setSupplierPhone(supplier.phone ?? "");
    setSupplierError(undefined);
    setSupplierPhoneError(undefined);
    setExpectedAt(addDaysIso(supplier.leadTimeDays));
    setShowSupplierDropdown(false);
  }

  function applyProductMatch(
    itemKey: string,
    typedName: string,
    existing: Product | undefined,
  ) {
    setItems((prev) =>
      prev.map((row) => {
        if (row.key !== itemKey) return row;
        if (existing) {
          return {
            ...row,
            name: typedName,
            matchedProductId: existing.id,
            sku: existing.sku,
            categoryId: existing.categoryId ?? "",
            unit: existing.unit,
            price: existing.price,
            costPrice: row.costPrice || existing.costPrice,
            reorderPoint: existing.reorderPoint,
            imageUrl: existing.imageUrl ?? row.imageUrl ?? "",
          };
        }
        return {
          ...row,
          name: typedName,
          matchedProductId: undefined,
        };
      }),
    );
  }

  function handleItemFieldChange<K extends keyof ProductFieldValues>(
    itemKey: string,
    field: K,
    value: ProductFieldValues[K],
  ) {
    if (field === "name") {
      const nextName = String(value);
      const matched = productByNormalizedName.get(
        normalizeProductName(nextName),
      );
      applyProductMatch(itemKey, nextName, matched);
      return;
    }

    setItems((prev) =>
      prev.map((row) =>
        row.key === itemKey ? { ...row, [field]: value } : row,
      ),
    );
  }

  async function save(action: PurchaseSaveAction) {
    if (submitLockRef.current || submitting || saving) return;

    setSubmitError(null);
    setSupplierError(undefined);
    setSupplierPhoneError(undefined);
    setItemErrors({});

    let hasError = false;
    const trimmedSupplier = supplierName.trim();
    if (!trimmedSupplier) {
      setSupplierError("Enter a supplier name");
      hasError = true;
    }

    const matchedSupplier = suppliers.find(
      (s) => s.name.trim().toLowerCase() === trimmedSupplier.toLowerCase(),
    );
    const trimmedPhone = supplierPhone.trim();
    if (!matchedSupplier && !trimmedPhone) {
      setSupplierPhoneError("Enter a supplier phone number");
      hasError = true;
    }

    const nextItemErrors: Record<string, ItemFieldErrors> = {};
    const seenNames = new Set<string>();
    const validatedItems: NewPurchasePayload["items"] = [];

    for (const item of items) {
      const parsed = poItemSchema.safeParse({
        categoryId: item.categoryId || null,
        sku: item.sku,
        name: item.name,
        unit: item.unit,
        price: item.price,
        costPrice: item.costPrice,
        reorderPoint: item.reorderPoint,
        imageUrl: item.imageUrl || undefined,
        quantityOrdered: item.quantityOrdered,
      });

      const rowErrs: ItemFieldErrors = {};
      if (!parsed.success) {
        hasError = true;
        for (const issue of parsed.error.issues) {
          const pathKey = String(issue.path[0] ?? "") as keyof ItemFieldErrors;
          if (pathKey && !rowErrs[pathKey]) {
            rowErrs[pathKey] = issue.message;
          }
        }
      }

      const norm = normalizeProductName(item.name);
      if (norm) {
        if (seenNames.has(norm)) {
          hasError = true;
          rowErrs.name = "Duplicate product name in this order";
        }
        seenNames.add(norm);
      }

      if (Object.keys(rowErrs).length > 0) {
        nextItemErrors[item.key] = rowErrs;
      } else if (parsed.success) {
        const matched = productByNormalizedName.get(norm);
        validatedItems.push({
          productId: matched?.id,
          name: parsed.data.name,
          sku: parsed.data.sku,
          categoryId: parsed.data.categoryId,
          unit: parsed.data.unit,
          price: parsed.data.price,
          unitCost: parsed.data.costPrice,
          reorderPoint: parsed.data.reorderPoint,
          leadTimeDays: matched?.leadTimeDays ?? 0,
          imageUrl: parsed.data.imageUrl || undefined,
          quantityOrdered: parsed.data.quantityOrdered,
        });
      }
    }

    if (hasError) {
      setItemErrors(nextItemErrors);
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      await onSaveOrder?.({
        supplierName: trimmedSupplier,
        supplierId: matchedSupplier?.id,
        supplierPhone: trimmedPhone || matchedSupplier?.phone,
        locationId: isMultiBranch ? effectiveLocationId || null : null,
        expectedAt: expectedAt.trim() ? expectedAt.trim() : null,
        items: validatedItems,
      }, action);
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : getErrorMessage(err),
      );
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  const isBusy = saving || submitting;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save("issue");
      }}
      noValidate className="space-y-6">
      <section className="grid gap-4 rounded-xl border border-border bg-card p-4 shadow-xs sm:grid-cols-2 sm:p-5">
        <div className="relative">
          <Label htmlFor="po-supplier" className="mb-1.5 block">
            Supplier *
          </Label>
          <Input
            id="po-supplier"
            type="text"
            placeholder="Enter supplier name or choose previous"
            value={supplierName}
            onFocus={() => setShowSupplierDropdown(true)}
            onBlur={() =>
              setTimeout(() => setShowSupplierDropdown(false), 150)
            }
            onChange={(e) => {
              handleSupplierInputChange(e.target.value);
              setShowSupplierDropdown(true);
            }}
            aria-invalid={!!supplierError}
          />
          {showSupplierDropdown && filteredSuppliers.length > 0 && (
            <ul
              role="listbox"
              aria-label="Previous suppliers"
              className="absolute z-30 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg"
            >
              {filteredSuppliers.map((supplier) => (
                <li key={supplier.id}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectSupplier(supplier);
                    }}
                    className="flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-accent"
                  >
                    <span className="truncate font-medium text-foreground">
                      {supplier.name}
                    </span>
                    {supplier.phone && (
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {supplier.phone}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {supplierError && (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {supplierError}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="po-supplier-phone" className="mb-1.5 block">
            Supplier phone *
          </Label>
          <Input
            id="po-supplier-phone"
            type="tel"
            placeholder="+251911..."
            value={supplierPhone}
            onChange={(e) => {
              setSupplierPhone(e.target.value);
              setSupplierPhoneError(undefined);
            }}
            aria-invalid={!!supplierPhoneError}
          />
          {supplierPhoneError && (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {supplierPhoneError}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="po-expected-date">Expected delivery date</Label>
          <DatePicker
            id="po-expected-date"
            value={expectedAt}
            onChange={setExpectedAt}
            placeholder="Select expected date"
            className="mt-1.5"
          />
        </div>

        {isMultiBranch && (
          <div className="sm:col-span-2">
            <Label htmlFor="po-branch">Deliver to branch</Label>
            <Select
              id="po-branch"
              value={effectiveLocationId}
              disabled={lockLocation}
              onValueChange={setLocationId}
              aria-label="Deliver to branch"
              className="mt-1.5"
            >
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-foreground">Items</h2>
            <p className="text-xs text-muted-foreground">
              Enter product details for each item. Matching an existing product
              updates its stock and cost price when received.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setItems((prev) => [...prev, createEmptyItem()])}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Add item</span>
          </Button>
        </div>

        <div className="space-y-4">
          {items.map((item, index) => {
            const matched = item.matchedProductId
              ? products.find((p) => p.id === item.matchedProductId)
              : productByNormalizedName.get(normalizeProductName(item.name));
            const isExisting = Boolean(matched);
            const errs = itemErrors[item.key] ?? {};
            const qty = Number.parseInt(item.quantityOrdered || "0", 10);
            const total = lineTotal(
              item.costPrice || "0",
              Number.isFinite(qty) && qty > 0 ? qty : 0,
            );

            const suggestions =
              item.name.trim().length > 0 && !isExisting
                ? products
                    .filter((p) =>
                      p.name
                        .toLowerCase()
                        .includes(item.name.trim().toLowerCase()),
                    )
                    .slice(0, 6)
                    .map((p) => ({ id: p.id, name: p.name, sku: p.sku }))
                : [];

            return (
              <div
                key={item.key}
                className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      Item {index + 1}
                    </span>
                    <span
                      className={
                        isExisting
                          ? "inline-flex rounded-full bg-info-soft px-2.5 py-0.5 text-xs font-semibold text-info"
                          : "inline-flex rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success"
                      }
                    >
                      {isExisting ? "Existing product" : "New product"}
                    </span>
                    {isExisting && (
                      <span className="text-xs text-muted-foreground">
                        Stock and cost price will be updated
                      </span>
                    )}
                  </div>

                  {items.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setItems((prev) =>
                          prev.filter((row) => row.key !== item.key),
                        )
                      }
                      aria-label={`Remove item ${index + 1}`}
                      className="text-danger hover:bg-danger-soft"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      <span>Remove</span>
                    </Button>
                  )}
                </div>

                <ProductFormFields
                  idPrefix={`po-item-${index}-`}
                  values={item}
                  errors={errs}
                  categories={categories}
                  onCreateCategory={onCreateCategory}
                  costLabel="Unit Cost *"
                  lockFilledFields={isExisting}
                  initialFilledKeys={
                    matched
                      ? {
                          sku: Boolean(matched.sku),
                          categoryId: Boolean(matched.categoryId),
                          unit: Boolean(matched.unit),
                          price: Boolean(matched.price),
                          reorderPoint: true,
                          imageUrl: Boolean(matched.imageUrl),
                        }
                      : {}
                  }
                  nameSuggestions={suggestions}
                  onSelectSuggestion={(selectedName) => {
                    const target = productByNormalizedName.get(
                      normalizeProductName(selectedName),
                    );
                    applyProductMatch(item.key, selectedName, target);
                  }}
                  onChange={(field, value) =>
                    handleItemFieldChange(item.key, field, value)
                  }
                />

                <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 sm:items-end">
                  <div className="space-y-2">
                    <label
                      htmlFor={`po-item-${index}-qty`}
                      className="text-sm font-medium"
                    >
                      Quantity ordered *
                    </label>
                    <Input
                      id={`po-item-${index}-qty`}
                      type="number"
                      min="1"
                      step="1"
                      value={item.quantityOrdered}
                      onChange={(e) =>
                        setItems((prev) =>
                          prev.map((row) =>
                            row.key === item.key
                              ? { ...row, quantityOrdered: e.target.value }
                              : row,
                          ),
                        )
                      }
                      aria-invalid={!!errs.quantityOrdered}
                    />
                    {errs.quantityOrdered && (
                      <p className="text-xs text-destructive" role="alert">
                        {errs.quantityOrdered}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between rounded-lg bg-muted/40 px-3.5 py-2.5 text-sm sm:justify-end sm:gap-3">
                    <span className="text-muted-foreground">Line total:</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatMoney(total)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end rounded-xl border border-border bg-card p-4 shadow-xs">
          <p className="text-base font-semibold text-foreground">
            Order total:{" "}
            <span className="tabular-nums text-primary">
              {formatMoney(orderTotal)}
            </span>
          </p>
        </div>
      </section>

      {submitError && <ErrorMessage message={submitError} />}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/purchases"
          className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent"
        >
          Cancel
        </Link>
        <Button
          type="button"
          variant="outline"
          disabled={isBusy}
          onClick={() => void save("draft")}
          className="min-h-11"
        >
          Save draft
        </Button>
        <Button type="submit" disabled={isBusy} className="min-h-11">
          {isBusy ? "Saving..." : "Issue order"}
        </Button>
      </div>
    </form>
  );
}
