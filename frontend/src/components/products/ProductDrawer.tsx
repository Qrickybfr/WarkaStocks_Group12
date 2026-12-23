"use client";

import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { Dialog } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  ProductFormFields,
  normalizeProductName,
  productCoreSchema,
  type ProductFieldValues,
} from "@/components/products/ProductFormFields";

import type { Category, Product } from "@/types/inventory";
import type { ProductFormValues } from "@/lib/hooks/inventory/use-products";
import { useStockSettings } from "@/lib/hooks/platform/use-settings";
import { useBranches } from "@/lib/hooks/platform/use-branches";

export const productSchema = productCoreSchema.extend({
  leadTimeDays: z.number().int().min(0, "Lead time cannot be negative"),
  openingStock: z
    .string()
    .optional()
    .refine((value) => {
      if (!value || value.trim() === "") return true;
      const num = Number(value);
      return Number.isInteger(num) && num >= 0;
    }, "Opening stock must be a non-negative whole number"),
  openingLocationId: z.string().optional(),
});

type ProductFormInput = z.input<typeof productSchema>;
type ProductFormData = z.output<typeof productSchema>;

interface ProductDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  categories: Category[];
  existingProducts: Product[];
  onSave: (values: ProductFormValues) => Promise<void> | void;
  onCreateCategory?: (name: string) => Promise<Category>;
}

export function ProductDrawer({
  open,
  onOpenChange,
  product,
  categories,
  existingProducts,
  onSave,
  onCreateCategory,
}: ProductDrawerProps) {
  const isEditing = !!product;
  const [submitError, setSubmitError] = useState<string | null>(null);
  const stockSettingsQuery = useStockSettings();
  const defaultUnit = stockSettingsQuery.data?.defaultUnit ?? "";
  const defaultReorderPoint = stockSettingsQuery.data?.defaultReorderPoint ?? 0;
  const { branches, mode, defaultBranchId, currentBranchId, canChooseBranch } =
    useBranches();
  const isMultiBranch = mode === "multi";
  const preferredBranchId = currentBranchId ?? defaultBranchId ?? "";

  const {
    control,
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormInput, unknown, ProductFormData>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      categoryId: "",
      sku: "",
      name: "",
      unit: "",
      price: "",
      costPrice: "",
      reorderPoint: 0,
      leadTimeDays: 0,
      imageUrl: "",
      openingStock: "",
      openingLocationId: "",
    },
  });

  const watchedValues = useWatch({ control });

  useEffect(() => {
    if (open) {
      reset({
        categoryId: product?.categoryId ?? "",
        sku: product?.sku ?? "",
        name: product?.name ?? "",
        unit: product?.unit ?? defaultUnit,
        price: product?.price ?? "",
        costPrice: product?.costPrice ?? "",
        reorderPoint: product?.reorderPoint ?? defaultReorderPoint,
        leadTimeDays: product?.leadTimeDays ?? 0,
        imageUrl: product?.imageUrl ?? "",
        openingStock: "",
        openingLocationId: preferredBranchId,
      });
    }
  }, [open, product, defaultUnit, defaultReorderPoint, preferredBranchId, reset]);

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setSubmitError(null);
    }
    onOpenChange(nextOpen);
  }

  const submitForm = async (values: ProductFormData) => {
    setSubmitError(null);
    const duplicateSku = existingProducts.some(
      (existing) =>
        existing.sku.trim().toLowerCase() === values.sku.trim().toLowerCase() &&
        existing.id !== product?.id,
    );

    if (duplicateSku) {
      setError("sku", {
        type: "manual",
        message: "This SKU is already being used.",
      });
      return;
    }

    const normalizedName = normalizeProductName(values.name);
    const duplicateName = existingProducts.some(
      (existing) =>
        normalizeProductName(existing.name) === normalizedName &&
        existing.id !== product?.id,
    );

    if (duplicateName) {
      setError("name", {
        type: "manual",
        message: "A product with this name already exists.",
      });
      return;
    }

    const parsedOpeningStock =
      !isEditing && values.openingStock && values.openingStock.trim() !== ""
        ? Number(values.openingStock.trim())
        : 0;

    try {
      await onSave({
        categoryId: values.categoryId || null,
        sku: values.sku.trim(),
        name: values.name.trim(),
        unit: values.unit.trim(),
        price: values.price.trim(),
        costPrice: values.costPrice.trim(),
        reorderPoint: values.reorderPoint,
        leadTimeDays: values.leadTimeDays,
        imageUrl: values.imageUrl || undefined,
        ...(!isEditing
          ? {
              openingStock: parsedOpeningStock,
              openingLocationId:
                parsedOpeningStock > 0
                  ? values.openingLocationId || preferredBranchId || null
                  : null,
            }
          : {}),
      });

      onOpenChange(false);
      reset();
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    }
  };

  const fieldValues: ProductFieldValues = {
    categoryId: watchedValues.categoryId ?? "",
    sku: watchedValues.sku ?? "",
    name: watchedValues.name ?? "",
    unit: watchedValues.unit ?? "",
    price: watchedValues.price ?? "",
    costPrice: watchedValues.costPrice ?? "",
    reorderPoint: Number(watchedValues.reorderPoint ?? 0),
    imageUrl: watchedValues.imageUrl ?? "",
  };

  const unitLabel = (watchedValues.unit ?? "").trim();

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title={isEditing ? "Edit Product" : "Add Product"}
      description={
        isEditing
          ? "Update the product information below."
          : "Enter the details of the new product."
      }
    >
      <form
        onSubmit={handleSubmit(submitForm)}
        className="max-h-[75vh] space-y-4 overflow-y-auto pr-1"
      >
        {submitError && <ErrorMessage message={submitError} />}
        <ProductFormFields
          values={fieldValues}
          errors={{
            sku: errors.sku?.message,
            name: errors.name?.message,
            categoryId: errors.categoryId?.message,
            unit: errors.unit?.message,
            price: errors.price?.message,
            costPrice: errors.costPrice?.message,
            reorderPoint: errors.reorderPoint?.message,
          }}
          categories={categories}
          onCreateCategory={onCreateCategory}
          onChange={(field, value) => {
            setValue(field, value as never, {
              shouldDirty: true,
              shouldValidate: true,
            });
          }}
        />

        {!isEditing && (
          <div className={isMultiBranch ? "grid grid-cols-2 gap-3" : ""}>
            <div className="space-y-2">
              <label htmlFor="openingStock" className="text-sm font-medium">
                Opening stock{unitLabel ? ` (${unitLabel})` : ""}
              </label>

              <Input
                id="openingStock"
                type="number"
                min="0"
                step="1"
                placeholder="0"
                {...register("openingStock")}
                aria-invalid={!!errors.openingStock}
              />

              {errors.openingStock && (
                <p className="text-xs text-destructive" role="alert">
                  {errors.openingStock.message}
                </p>
              )}
            </div>

            {isMultiBranch && (
              <div className="space-y-2">
                <label
                  htmlFor="openingLocationId"
                  className="text-sm font-medium"
                >
                  Branch
                </label>

                <Select
                  id="openingLocationId"
                  value={watchedValues.openingLocationId || preferredBranchId}
                  disabled={!canChooseBranch}
                  onValueChange={(value) =>
                    setValue("openingLocationId", value, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  aria-label="Opening stock branch"
                >
                  {branches.map((branch) => (
                    <option key={branch.id} value={branch.id}>
                      {branch.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>

          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Create Product"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
