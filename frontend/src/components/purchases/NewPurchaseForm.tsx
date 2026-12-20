"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { SuccessMessage } from "@/components/feedback/SuccessMessage";
import { lineTotal, sum } from "@/components/orders/cents";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { formatMoney } from "@/lib/formatters";
import type { Supplier } from "@/types/commerce";
import type { Product } from "@/types/inventory";

const poLineSchema = z.object({
  productName: z.string().trim().min(1, "Enter a product"),
  quantityOrdered: z.coerce
    .number()
    .int("Quantity must be a whole number")
    .min(1, "Quantity must be at least 1"),
  unitCost: z
    .string()
    .trim()
    .regex(/^\d+(?:\.\d{1,2})?$/, "Enter a valid cost (up to 2 decimals)")
    .refine((val) => Number.parseFloat(val) > 0, {
      message: "Unit cost must be greater than 0",
    }),
});

const newPurchaseSchema = z
  .object({
    supplierName: z.string().trim().min(1, "Enter a supplier"),
    expectedAt: z.string().optional(),
    items: z
      .array(poLineSchema)
      .min(1, "Add at least one item line"),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.items.forEach((item, index) => {
      const normalized = item.productName.trim().toLowerCase();
      if (!normalized) return;
      if (seen.has(normalized)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Duplicate product is not allowed",
          path: ["items", index, "productName"],
        });
      }
      seen.add(normalized);
    });
  });

type NewPurchaseInput = z.input<typeof newPurchaseSchema>;
type NewPurchaseValues = z.output<typeof newPurchaseSchema>;

export interface NewPurchasePayload {
  supplierName: string;
  expectedAt: string | null;
  items: {
    productName: string;
    quantityOrdered: number;
    unitCost: string;
  }[];
}

export interface NewPurchaseFormProps {
  suppliers?: Supplier[];
  products?: Product[];
  saving?: boolean;
  onSaveDraft?: (payload: NewPurchasePayload) => Promise<void> | void;
  onCreateSupplier?: (input: {
    name: string;
    phone?: string;
    leadTimeDays: number;
  }) => Promise<void> | void;
}

export function NewPurchaseForm({
  suppliers: _suppliers = [],
  products: _products = [],
  saving = false,
  onSaveDraft,
}: NewPurchaseFormProps) {
  void _suppliers;
  void _products;

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<NewPurchaseInput, unknown, NewPurchaseValues>({
    resolver: zodResolver(newPurchaseSchema),
    defaultValues: {
      supplierName: "",
      expectedAt: "",
      items: [{ productName: "", quantityOrdered: 1, unitCost: "" }],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: "items",
  });

  const watchedItems = watch("items");
  const orderTotal = useMemo(() => {
    const totals = (watchedItems ?? []).map((item) => {
      const qty =
        typeof item.quantityOrdered === "number"
          ? item.quantityOrdered
          : Number.parseInt(String(item.quantityOrdered ?? 0), 10);
      return lineTotal(item.unitCost ?? "0", Number.isFinite(qty) ? qty : 0);
    });
    return sum(totals);
  }, [watchedItems]);

  async function onSubmit(values: NewPurchaseValues) {
    setSubmitError(null);
    setSavedSuccess(false);
    try {
      await onSaveDraft?.({
        supplierName: values.supplierName,
        expectedAt: values.expectedAt?.trim() ? values.expectedAt.trim() : null,
        items: values.items.map((item) => ({
          productName: item.productName,
          quantityOrdered: item.quantityOrdered,
          unitCost: item.unitCost,
        })),
      });
      setSavedSuccess(true);
    } catch (error) {
      setSubmitError(getErrorMessage(error));
    }
  }

  const isBusy = saving || isSubmitting;

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-6"
    >
      {savedSuccess && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
          <SuccessMessage message="Purchase order saved as draft." />
          <Link
            href="/purchases"
            className="inline-flex min-h-11 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            Back to purchase orders
          </Link>
        </div>
      )}

      <section className="grid gap-4 rounded-xl border border-border bg-card p-4 shadow-xs sm:grid-cols-2 sm:p-5">
        <div>
          <Label htmlFor="po-supplier">Supplier</Label>
          <Input
            id="po-supplier"
            type="text"
            placeholder="Enter supplier name"
            aria-invalid={!!errors.supplierName}
            className="mt-1.5"
            {...register("supplierName")}
          />
          {errors.supplierName && (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {errors.supplierName.message}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="po-expected-date">Expected delivery date</Label>
          <Controller
            control={control}
            name="expectedAt"
            render={({ field }) => (
              <DatePicker
                id="po-expected-date"
                value={field.value ?? ""}
                onChange={field.onChange}
                placeholder="Select delivery date"
                aria-invalid={!!errors.expectedAt}
                className="mt-1.5"
              />
            )}
          />
          {errors.expectedAt && (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {errors.expectedAt.message}
            </p>
          )}
        </div>
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Order items</h2>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              append({ productName: "", quantityOrdered: 1, unitCost: "" })
            }
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>Add line</span>
          </Button>
        </div>

        {errors.items?.root?.message && (
          <ErrorMessage message={errors.items.root.message} />
        )}

        <div className="space-y-3">
          {fields.map((field, index) => {
            const lineErr = errors.items?.[index];
            const currentItem = watchedItems?.[index];
            const qtyNum = Number.parseInt(
              String(currentItem?.quantityOrdered ?? 0),
              10,
            );
            const currentLineTotal = lineTotal(
              currentItem?.unitCost ?? "0",
              Number.isFinite(qtyNum) ? qtyNum : 0,
            );

            return (
              <div
                key={field.id}
                className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[1.6fr_0.8fr_1fr_auto] sm:items-start"
              >
                <div>
                  <Label htmlFor={`po-product-${index}`}>Product</Label>
                  <Input
                    id={`po-product-${index}`}
                    type="text"
                    placeholder="Enter product name or type"
                    aria-invalid={!!lineErr?.productName}
                    className="mt-1.5"
                    {...register(`items.${index}.productName`)}
                  />
                  {lineErr?.productName && (
                    <p className="mt-1 text-xs text-destructive" role="alert">
                      {lineErr.productName.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor={`po-qty-${index}`}>Quantity</Label>
                  <Input
                    id={`po-qty-${index}`}
                    type="number"
                    min={1}
                    step={1}
                    inputMode="numeric"
                    aria-invalid={!!lineErr?.quantityOrdered}
                    className="mt-1.5"
                    {...register(`items.${index}.quantityOrdered`)}
                  />
                  {lineErr?.quantityOrdered && (
                    <p className="mt-1 text-xs text-destructive" role="alert">
                      {lineErr.quantityOrdered.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor={`po-cost-${index}`}>Unit cost (ETB)</Label>
                  <Input
                    id={`po-cost-${index}`}
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    aria-invalid={!!lineErr?.unitCost}
                    className="mt-1.5"
                    {...register(`items.${index}.unitCost`)}
                  />
                  {lineErr?.unitCost && (
                    <p className="mt-1 text-xs text-destructive" role="alert">
                      {lineErr.unitCost.message}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
                  <span className="text-sm font-semibold text-foreground sm:pt-7">
                    {formatMoney(currentLineTotal)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={fields.length <= 1}
                    onClick={() => remove(index)}
                    aria-label={`Remove line ${index + 1}`}
                    className="text-muted-foreground hover:text-danger"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-border pt-4 text-base font-semibold text-foreground">
          <span>Order total</span>
          <span>{formatMoney(orderTotal)}</span>
        </div>
      </section>

      {submitError && <ErrorMessage message={submitError} />}

      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link
          href="/purchases"
          className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
        >
          Cancel
        </Link>
        <Button type="submit" disabled={isBusy}>
          {isBusy ? "Saving..." : "Save as draft"}
        </Button>
      </div>
    </form>
  );
}
