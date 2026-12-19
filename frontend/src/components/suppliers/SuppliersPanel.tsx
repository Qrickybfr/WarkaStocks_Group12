"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { formatQuantity } from "@/lib/formatters";
import type { Supplier } from "@/types/commerce";

const createSupplierSchema = z.object({
  name: z.string().trim().min(1, "Supplier name is required"),
  phone: z.string().trim().optional(),
  leadTimeDays: z.coerce
    .number()
    .int("Lead time must be a whole number")
    .min(0, "Lead time must be 0 or more")
    .max(90, "Lead time must be 90 days or less"),
});

type CreateSupplierInput = z.input<typeof createSupplierSchema>;
type CreateSupplierValues = z.output<typeof createSupplierSchema>;

export interface SuppliersPanelProps {
  suppliers?: Supplier[];
  isLoading?: boolean;
  loadError?: unknown;
  saving?: boolean;
  onRetry?: () => void;
  onCreateSupplier?: (input: {
    name: string;
    phone?: string;
    leadTimeDays: number;
  }) => Promise<void> | void;
}

export function SuppliersPanel({
  suppliers = [],
  isLoading = false,
  loadError = null,
  saving = false,
  onRetry,
  onCreateSupplier,
}: SuppliersPanelProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateSupplierInput, unknown, CreateSupplierValues>({
    resolver: zodResolver(createSupplierSchema),
    defaultValues: {
      name: "",
      phone: "",
      leadTimeDays: 7,
    },
  });

  const columns: Column<Supplier>[] = [
    {
      key: "name",
      header: "Name",
      render: (row) => <span className="font-medium">{row.name}</span>,
    },
    {
      key: "phone",
      header: "Phone",
      render: (row) => (
        <span className="text-muted-foreground">{row.phone || "-"}</span>
      ),
    },
    {
      key: "leadTimeDays",
      header: "Lead time",
      render: (row) => (
        <span>{formatQuantity(row.leadTimeDays)} days</span>
      ),
    },
  ];

  async function onSubmit(values: CreateSupplierValues) {
    setSubmitError(null);
    try {
      await onCreateSupplier?.({
        name: values.name,
        phone: values.phone || undefined,
        leadTimeDays: values.leadTimeDays,
      });
      reset({ name: "", phone: "", leadTimeDays: 7 });
      setDialogOpen(false);
    } catch (error) {
      setSubmitError(getErrorMessage(error));
    }
  }

  if (isLoading) {
    return <LoadingState message="Loading suppliers..." />;
  }

  if (loadError) {
    return (
      <ErrorState
        description={
          typeof loadError === "string"
            ? loadError
            : getErrorMessage(loadError)
        }
        onRetry={onRetry}
      />
    );
  }

  const isBusy = saving || isSubmitting;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {formatQuantity(suppliers.length)} supplier
          {suppliers.length === 1 ? "" : "s"}
        </p>

        <Button
          type="button"
          onClick={() => {
            setSubmitError(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>Add supplier</span>
        </Button>
      </div>

      {suppliers.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <EmptyState
            title="No suppliers yet"
            description="Add a supplier to start creating purchase orders."
            action={
              <Button type="button" onClick={() => setDialogOpen(true)}>
                <Plus className="size-4" aria-hidden="true" />
                <span>Add supplier</span>
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              data={suppliers}
              getRowId={(row) => row.id}
            />
          </div>

          <ul className="space-y-3 md:hidden">
            {suppliers.map((supplier) => (
              <li
                key={supplier.id}
                className="min-h-11 rounded-xl border border-border bg-card p-4 shadow-xs"
              >
                <p className="text-sm font-semibold text-foreground">
                  {supplier.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{supplier.phone || "No phone"}</span>
                  <span>{formatQuantity(supplier.leadTimeDays)} days lead</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <Dialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Add supplier"
        description="Enter supplier contact details and expected delivery lead time."
      >
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {submitError && <ErrorMessage message={submitError} />}

          <div>
            <Label htmlFor="supplier-name">Name</Label>
            <Input
              id="supplier-name"
              placeholder="Supplier name"
              aria-invalid={!!errors.name}
              className="mt-1.5"
              {...register("name")}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-destructive" role="alert">
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="supplier-phone">Phone (optional)</Label>
            <Input
              id="supplier-phone"
              type="tel"
              placeholder="0911..."
              aria-invalid={!!errors.phone}
              className="mt-1.5"
              {...register("phone")}
            />
            {errors.phone && (
              <p className="mt-1 text-xs text-destructive" role="alert">
                {errors.phone.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="supplier-lead-time">Lead time (days)</Label>
            <Input
              id="supplier-lead-time"
              type="number"
              min={0}
              max={90}
              step={1}
              aria-invalid={!!errors.leadTimeDays}
              className="mt-1.5"
              {...register("leadTimeDays")}
            />
            {errors.leadTimeDays && (
              <p className="mt-1 text-xs text-destructive" role="alert">
                {errors.leadTimeDays.message}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isBusy}>
              {isBusy ? "Saving..." : "Save supplier"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

