"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import type { Customer } from "@/types/commerce";

const customerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Customer name is required")
    .max(100, "Name must be 100 characters or less"),
  phone: z
    .string()
    .trim()
    .min(1, "Phone number is required")
    .refine(
      (val) => {
        if (!/^[0-9+\-\s]+$/.test(val)) return false;
        const digits = val.replace(/\D/g, "").length;
        return digits >= 7 && digits <= 15;
      },
      {
        message:
          "Enter a valid phone number (7 to 15 digits; +, - and spaces allowed)",
      },
    ),
  email: z
    .string()
    .trim()
    .refine(
      (val) => !val || z.string().email().safeParse(val).success,
      { message: "Enter a valid email address" },
    ),
  address: z
    .string()
    .trim()
    .max(200, "Address must be 200 characters or less"),
  notes: z
    .string()
    .trim()
    .max(500, "Notes must be 500 characters or less"),
});

export type CustomerFormValues = z.infer<typeof customerSchema>;

export interface CustomerFormSubmitInput {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

interface CustomerFormDialogProps {
  open: boolean;
  onClose: () => void;
  customer?: Customer;
  saving?: boolean;
  error?: unknown;
  onSubmit: (input: CustomerFormSubmitInput) => Promise<void> | void;
}

export function CustomerFormDialog({
  open,
  onClose,
  customer,
  saving = false,
  error = null,
  onSubmit,
}: CustomerFormDialogProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    values: {
      name: customer?.name ?? "",
      phone: customer?.phone ?? "",
      email: customer?.email ?? "",
      address: customer?.address ?? "",
      notes: customer?.notes ?? "",
    },
  });

  async function handleFormSubmit(values: CustomerFormValues) {
    setSubmitError(null);
    try {
      await onSubmit({
        name: values.name,
        phone: values.phone,
        email: customer ? values.email : values.email || undefined,
        address: customer ? values.address : values.address || undefined,
        notes: customer ? values.notes : values.notes || undefined,
      });
      onClose();
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    }
  }

  const displayedError =
    submitError ??
    (error
      ? typeof error === "string"
        ? error
        : getErrorMessage(error)
      : null);

  const isBusy = saving || isSubmitting;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setSubmitError(null);
          onClose();
        }
      }}
      title={customer ? "Edit customer" : "Add customer"}
      description="Enter customer contact details."
    >
      <form
        onSubmit={handleSubmit(handleFormSubmit)}
        noValidate
        className="space-y-4"
      >
        {displayedError && <ErrorMessage message={displayedError} />}

        <div>
          <Label htmlFor="customer-name">Name</Label>
          <Input
            id="customer-name"
            placeholder="Customer name"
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
          <Label htmlFor="customer-phone">Phone</Label>
          <Input
            id="customer-phone"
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
          <Label htmlFor="customer-email">Email (optional)</Label>
          <Input
            id="customer-email"
            type="email"
            placeholder="name@company.com"
            aria-invalid={!!errors.email}
            className="mt-1.5"
            {...register("email")}
          />
          {errors.email && (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="customer-address">Address (optional)</Label>
          <Input
            id="customer-address"
            placeholder="Street, city"
            aria-invalid={!!errors.address}
            className="mt-1.5"
            {...register("address")}
          />
          {errors.address && (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {errors.address.message}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="customer-notes">Notes (optional)</Label>
          <Input
            id="customer-notes"
            placeholder="Delivery or payment preferences"
            aria-invalid={!!errors.notes}
            className="mt-1.5"
            {...register("notes")}
          />
          {errors.notes && (
            <p className="mt-1 text-xs text-destructive" role="alert">
              {errors.notes.message}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={isBusy}>
            {isBusy ? "Saving..." : customer ? "Save changes" : "Add customer"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

