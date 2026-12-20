"use client";

import { useRef, useState } from "react";
import { ImagePlus, Plus, X } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/errors";
import type { Category } from "@/types/inventory";

export function normalizeProductName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

const MAX_IMAGE_INPUT_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 600;

export async function resizeProductImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file (PNG, JPG, or WebP).");
  }
  if (file.size > MAX_IMAGE_INPUT_BYTES) {
    throw new Error("Image file size must be 5 MB or smaller.");
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Unable to read image file."));
      }
    };
    reader.onerror = () => reject(new Error("Unable to read image file."));
    reader.readAsDataURL(file);
  });

  return await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(
        1,
        MAX_IMAGE_DIMENSION / Math.max(img.width, img.height, 1),
      );
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", 0.78));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export const productCoreSchema = z.object({
  categoryId: z.string().nullable(),
  sku: z.string().trim().min(1, "SKU is required"),
  name: z.string().trim().min(2, "Product name must contain at least 2 characters"),
  unit: z.string().trim().min(1, "Unit is required"),
  price: z.string().refine(
    (value) =>
      value.trim() !== "" &&
      Number.isFinite(Number(value)) &&
      Number(value) >= 0,
    "Enter a valid non-negative selling price",
  ),
  costPrice: z.string().refine(
    (value) =>
      value.trim() !== "" &&
      Number.isFinite(Number(value)) &&
      Number(value) >= 0,
    "Enter a valid non-negative cost price",
  ),
  reorderPoint: z
    .number()
    .int("Reorder point must be a whole number")
    .min(0, "Reorder point cannot be negative"),
  imageUrl: z.string().optional(),
});

export interface ProductFieldValues {
  categoryId: string | null;
  sku: string;
  name: string;
  unit: string;
  price: string;
  costPrice: string;
  reorderPoint: number;
  imageUrl?: string;
}

export interface ProductFieldErrors {
  sku?: string;
  name?: string;
  categoryId?: string;
  unit?: string;
  price?: string;
  costPrice?: string;
  reorderPoint?: string;
}

export interface ProductNameSuggestion {
  id: string;
  name: string;
  sku: string;
}

interface ProductFormFieldsProps {
  idPrefix?: string;
  values: ProductFieldValues;
  errors?: ProductFieldErrors;
  categories: Category[];
  onChange: <K extends keyof ProductFieldValues>(
    field: K,
    value: ProductFieldValues[K],
  ) => void;
  onCreateCategory?: (name: string) => Promise<Category>;
  costLabel?: string;
  lockIdentity?: boolean;
  lockFilledFields?: boolean;
  initialFilledKeys?: Partial<Record<keyof ProductFieldValues, boolean>>;
  nameSuggestions?: ProductNameSuggestion[];
  onSelectSuggestion?: (name: string) => void;
}

export function ProductFormFields({
  idPrefix = "",
  values,
  errors = {},
  categories,
  onChange,
  onCreateCategory,
  costLabel = "Cost Price *",
  lockIdentity = false,
  lockFilledFields = false,
  initialFilledKeys = {},
  nameSuggestions = [],
  onSelectSuggestion,
}: ProductFormFieldsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const isFieldLocked = (field: keyof ProductFieldValues) => {
    if (lockIdentity && (field === "name" || field === "sku")) return true;
    if (lockFilledFields && initialFilledKeys[field]) return true;
    return false;
  };

  async function handleImageSelect(file?: File) {
    if (!file) return;
    setImageError(null);
    try {
      const resized = await resizeProductImage(file);
      onChange("imageUrl", resized);
    } catch (err) {
      setImageError(getErrorMessage(err));
    }
  }

  async function handleAddCategory() {
    if (!onCreateCategory) return;
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setCategoryError("Enter a category name.");
      return;
    }
    setCategoryError(null);
    setSavingCategory(true);
    try {
      const created = await onCreateCategory(trimmed);
      onChange("categoryId", created.id);
      setNewCategoryName("");
      setAddingCategory(false);
    } catch (err) {
      setCategoryError(getErrorMessage(err));
    } finally {
      setSavingCategory(false);
    }
  }

  const pid = (name: string) => `${idPrefix}${name}`;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <label className="text-sm font-medium">Product Image (Optional)</label>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            void handleImageSelect(event.target.files?.[0]);
            event.target.value = "";
          }}
        />

        {values.imageUrl ? (
          <div className="relative overflow-hidden rounded-xl border border-border bg-muted/20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={values.imageUrl}
              alt="Product preview"
              className="h-36 w-full object-contain p-2"
            />
            {!isFieldLocked("imageUrl") && (
              <div className="absolute right-2 top-2 flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 px-2.5 text-xs"
                >
                  Change
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="destructive"
                  aria-label="Remove product image"
                  onClick={() => onChange("imageUrl", "")}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={isFieldLocked("imageUrl")}
            onClick={() => fileInputRef.current?.click()}
            className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 py-5 text-center transition-colors hover:border-primary/50 hover:bg-muted/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <div className="flex size-10 items-center justify-center rounded-full bg-secondary text-primary">
              <ImagePlus className="size-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">
                Upload product image
              </p>
              <p className="text-xs text-muted-foreground">
                PNG, JPG, or WebP up to 5 MB
              </p>
            </div>
          </button>
        )}

        {imageError && (
          <p className="text-xs text-destructive" role="alert">
            {imageError}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor={pid("sku")} className="text-sm font-medium">
          SKU *
        </label>

        <Input
          id={pid("sku")}
          placeholder="e.g. SKU-1042"
          value={values.sku}
          disabled={isFieldLocked("sku")}
          onChange={(e) => onChange("sku", e.target.value)}
          aria-invalid={!!errors.sku}
        />

        {errors.sku && (
          <p className="text-sm text-destructive" role="alert">
            {errors.sku}
          </p>
        )}
      </div>

      <div className="relative space-y-2">
        <label htmlFor={pid("name")} className="text-sm font-medium">
          Product Name *
        </label>

        <Input
          id={pid("name")}
          placeholder="Enter product name"
          value={values.name}
          disabled={isFieldLocked("name")}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
          onChange={(e) => {
            onChange("name", e.target.value);
            setShowSuggestions(true);
          }}
          aria-invalid={!!errors.name}
        />

        {showSuggestions && nameSuggestions.length > 0 && onSelectSuggestion && (
          <ul
            role="listbox"
            className="absolute z-30 mt-1 max-h-44 w-full overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-lg"
          >
            {nameSuggestions.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelectSuggestion(item.name);
                    setShowSuggestions(false);
                  }}
                  className="flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-left text-sm hover:bg-accent"
                >
                  <span className="truncate font-medium text-foreground">
                    {item.name}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {item.sku}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {errors.name && (
          <p className="text-sm text-destructive" role="alert">
            {errors.name}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor={pid("categoryId")} className="text-sm font-medium">
          Category
        </label>

        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <Select
              id={pid("categoryId")}
              value={values.categoryId ?? ""}
              disabled={isFieldLocked("categoryId")}
              onValueChange={(value) => onChange("categoryId", value)}
              aria-label="Category"
            >
              <option value="">Uncategorized</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>

          {onCreateCategory &&
            !addingCategory &&
            !isFieldLocked("categoryId") && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setAddingCategory(true);
                  setCategoryError(null);
                }}
                className="h-11 shrink-0 gap-1.5 px-3"
              >
                <Plus className="size-4" />
                New
              </Button>
            )}
        </div>

        {addingCategory && onCreateCategory && (
          <div className="space-y-2 rounded-lg border border-border bg-muted/40 p-2.5">
            <div className="flex items-center gap-2">
              <Input
                value={newCategoryName}
                onChange={(e) => {
                  setNewCategoryName(e.target.value);
                  if (categoryError) setCategoryError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddCategory();
                  } else if (e.key === "Escape") {
                    setAddingCategory(false);
                    setNewCategoryName("");
                    setCategoryError(null);
                  }
                }}
                placeholder="New category name"
                aria-label="New category name"
                disabled={savingCategory}
                className="h-10 flex-1 bg-background"
              />
              <Button
                type="button"
                size="sm"
                disabled={savingCategory}
                onClick={() => void handleAddCategory()}
                className="h-10 px-3"
              >
                {savingCategory ? "Adding..." : "Add"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={savingCategory}
                onClick={() => {
                  setAddingCategory(false);
                  setNewCategoryName("");
                  setCategoryError(null);
                }}
                className="h-10 px-2.5"
              >
                Cancel
              </Button>
            </div>
            {categoryError && (
              <p className="text-xs text-destructive" role="alert">
                {categoryError}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor={pid("unit")} className="text-sm font-medium">
          Unit *
        </label>

        <Input
          id={pid("unit")}
          placeholder="e.g. Piece, Carton, Bottle"
          value={values.unit}
          disabled={isFieldLocked("unit")}
          onChange={(e) => onChange("unit", e.target.value)}
          aria-invalid={!!errors.unit}
        />

        {errors.unit && (
          <p className="text-sm text-destructive" role="alert">
            {errors.unit}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <label htmlFor={pid("price")} className="text-sm font-medium">
            Selling Price *
          </label>

          <Input
            id={pid("price")}
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={values.price}
            disabled={isFieldLocked("price")}
            onChange={(e) => onChange("price", e.target.value)}
            aria-invalid={!!errors.price}
          />

          {errors.price && (
            <p className="text-xs text-destructive" role="alert">
              {errors.price}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor={pid("costPrice")} className="text-sm font-medium">
            {costLabel}
          </label>

          <Input
            id={pid("costPrice")}
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={values.costPrice}
            disabled={isFieldLocked("costPrice")}
            onChange={(e) => onChange("costPrice", e.target.value)}
            aria-invalid={!!errors.costPrice}
          />

          {errors.costPrice && (
            <p className="text-xs text-destructive" role="alert">
              {errors.costPrice}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor={pid("reorderPoint")} className="text-sm font-medium">
          Reorder Point *
        </label>

        <Input
          id={pid("reorderPoint")}
          type="number"
          min="0"
          step="1"
          value={values.reorderPoint}
          disabled={isFieldLocked("reorderPoint")}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            onChange("reorderPoint", Number.isFinite(parsed) ? parsed : 0);
          }}
          aria-invalid={!!errors.reorderPoint}
        />

        {errors.reorderPoint && (
          <p className="text-xs text-destructive" role="alert">
            {errors.reorderPoint}
          </p>
        )}
      </div>
    </div>
  );
}
