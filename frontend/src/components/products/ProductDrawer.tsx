
"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";

import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

import type {
  Category,
  Product,
} from "@/types/inventory";

import type {
  ProductFormValues,
} from "@/lib/hooks/inventory/use-products";

const productSchema = z.object({
  categoryId: z.string().nullable(),

  sku: z.string().trim().min(1, "SKU is required"),

  name: z.string().trim().min(2, "Product name must contain at least 2 characters"),

  unit: z.string().trim().min(1, "Unit is required"),

  price: z.string().refine(
    (value) =>
      value.trim() !== "" &&
      Number.isFinite(Number(value)) &&
      Number(value) >= 0,
    "Enter a valid non-negative selling price"
  ),

  costPrice: z.string().refine(
    (value) =>
      value.trim() !== "" &&
      Number.isFinite(Number(value)) &&
      Number(value) >= 0,
    "Enter a valid non-negative cost price"
  ),

  reorderPoint: z.number().int().min(0, "Reorder point cannot be negative"),

  leadTimeDays: z.number().int().min(0, "Lead time cannot be negative"),
});

type ProductFormData = z.infer<typeof productSchema>;

interface ProductDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: Product | null;
  categories: Category[];
  existingProducts: Product[];
  onSave: (values: ProductFormValues) => void;
}

export function ProductDrawer({
  open,
  onOpenChange,
  product,
  categories,
  existingProducts,
  onSave,
}: ProductDrawerProps) {
  const isEditing = !!product;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormData>({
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
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        categoryId: product?.categoryId ?? "",
        sku: product?.sku ?? "",
        name: product?.name ?? "",
        unit: product?.unit ?? "",
        price: product?.price ?? "",
        costPrice: product?.costPrice ?? "",
        reorderPoint: product?.reorderPoint ?? 0,
        leadTimeDays: product?.leadTimeDays ?? 0,
      });
    }
  }, [open, product, reset]);

  const submitForm = (values: ProductFormData) => {
    const duplicateSku = existingProducts.some(
      (existing) =>
        existing.sku.trim().toLowerCase() ===
          values.sku.trim().toLowerCase() &&
        existing.id !== product?.id
    );

    if (duplicateSku) {
      setError("sku", {
        type: "manual",
        message: "This SKU is already being used.",
      });
      return;
    }

    onSave({
      ...values,
      categoryId: values.categoryId || null,
      sku: values.sku.trim(),
      name: values.name.trim(),
      unit: values.unit.trim(),
      price: values.price.trim(),
      costPrice: values.costPrice.trim(),
    });

    onOpenChange(false);
    reset();
  };

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? "Edit Product" : "Add Product"}
      description={
        isEditing
          ? "Update the product information below."
          : "Enter the details of the new product."
      }
    >
      <form
        onSubmit={handleSubmit(submitForm)}
        className="space-y-5"
        noValidate
      >
        <div className="space-y-2">
          <label htmlFor="sku" className="text-sm font-medium">
            SKU *
          </label>

          <Input
            id="sku"
            placeholder="e.g. ELEC-001"
            {...register("sku")}
            aria-invalid={!!errors.sku}
          />

          {errors.sku && (
            <p className="text-sm text-destructive" role="alert">
              {errors.sku.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="name" className="text-sm font-medium">
            Product Name *
          </label>

          <Input
            id="name"
            placeholder="Enter product name"
            {...register("name")}
            aria-invalid={!!errors.name}
          />

          {errors.name && (
            <p className="text-sm text-destructive" role="alert">
              {errors.name.message}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="categoryId" className="text-sm font-medium">
            Category
          </label>

          <select
            id="categoryId"
            {...register("categoryId")}
            className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="">Uncategorized</option>

            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label htmlFor="unit" className="text-sm font-medium">
            Unit *
          </label>

          <Input
            id="unit"
            placeholder="e.g. Piece, Carton, Bottle"
            {...register("unit")}
            aria-invalid={!!errors.unit}
          />

          {errors.unit && (
            <p className="text-sm text-destructive" role="alert">
              {errors.unit.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label htmlFor="price" className="text-sm font-medium">
              Selling Price *
            </label>

            <Input
              id="price"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              {...register("price")}
              aria-invalid={!!errors.price}
            />

            {errors.price && (
              <p className="text-xs text-destructive" role="alert">
                {errors.price.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="costPrice" className="text-sm font-medium">
              Cost Price *
            </label>

            <Input
              id="costPrice"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              {...register("costPrice")}
              aria-invalid={!!errors.costPrice}
            />

            {errors.costPrice && (
              <p className="text-xs text-destructive" role="alert">
                {errors.costPrice.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label htmlFor="reorderPoint" className="text-sm font-medium">
              Reorder Point *
            </label>

            <Input
              id="reorderPoint"
              type="number"
              min="0"
              step="1"
              {...register("reorderPoint", {
                valueAsNumber: true,
              })}
              aria-invalid={!!errors.reorderPoint}
            />

            {errors.reorderPoint && (
              <p className="text-xs text-destructive" role="alert">
                {errors.reorderPoint.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label htmlFor="leadTimeDays" className="text-sm font-medium">
              Lead Time (Days) *
            </label>

            <Input
              id="leadTimeDays"
              type="number"
              min="0"
              step="1"
              {...register("leadTimeDays", {
                valueAsNumber: true,
              })}
              aria-invalid={!!errors.leadTimeDays}
            />

            {errors.leadTimeDays && (
              <p className="text-xs text-destructive" role="alert">
                {errors.leadTimeDays.message}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t pt-5 sm:flex-row sm:justify-end">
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
    </Drawer>
  );
}
