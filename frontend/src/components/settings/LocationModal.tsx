"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Check, ChevronDown, MapPin, Phone, X } from "lucide-react";
import { useForm } from "react-hook-form";
import type { BusinessLocationItem } from "@/components/settings/business-settings-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  locationSchema,
  type LocationFormValues,
} from "@/lib/validations/business-settings";

export function LocationModal({
  editingLocation,
  onClose,
  onSave,
}: {
  editingLocation: BusinessLocationItem | null;
  onClose: () => void;
  onSave: (values: LocationFormValues) => void;
}) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LocationFormValues>({
    resolver: zodResolver(locationSchema),
    defaultValues: editingLocation
      ? {
          name: editingLocation.name,
          type: editingLocation.type,
          address: editingLocation.address,
          phone: editingLocation.phone ?? "",
          isPrimary: editingLocation.isPrimary,
        }
      : {
          name: "",
          type: "SHOWROOM",
          address: "",
          phone: "",
          isPrimary: false,
        },
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#f2f4f7] pb-4">
          <div>
            <h3
              id="location-modal-title"
              className="text-base font-bold text-[#101828]"
            >
              {editingLocation ? "Edit Branch" : "Add Branch"}
            </h3>
            <p className="mt-0.5 text-xs text-[#667085]">
              {editingLocation
                ? "Update branch details."
                : "Register a new showroom or storage depot for your business."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location modal"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#667085] hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit(onSave)}
          noValidate
          className="mt-5 space-y-4"
        >
          <div>
            <Label htmlFor="loc-name">
              Location Name <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-1.5">
              <Building2
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="loc-name"
                type="text"
                placeholder="e.g. Bole Main Showroom"
                aria-invalid={!!errors.name}
                className="bg-card pl-10"
                {...register("name")}
              />
            </div>
            {errors.name && (
              <p className="mt-1 text-xs text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="loc-type">
              Location Type <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-1.5">
              <select
                id="loc-type"
                aria-invalid={!!errors.type}
                className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pl-3.5 pr-9 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20"
                {...register("type")}
              >
                <option value="SHOWROOM">Showroom</option>
                <option value="DEPOT">Depot / Warehouse</option>
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]"
                aria-hidden="true"
              />
            </div>
            {errors.type && (
              <p className="mt-1 text-xs text-destructive">
                {errors.type.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="loc-address">Address</Label>
            <div className="relative mt-1.5">
              <MapPin
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="loc-address"
                type="text"
                placeholder="Sub-city, Woreda, Street or Plot (optional)"
                aria-invalid={!!errors.address}
                className="bg-card pl-10"
                {...register("address")}
              />
            </div>
            {errors.address && (
              <p className="mt-1 text-xs text-destructive">
                {errors.address.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="loc-phone">Phone</Label>
            <div className="relative mt-1.5">
              <Phone
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="loc-phone"
                type="tel"
                placeholder="+251 91 234 5678 (optional)"
                aria-invalid={!!errors.phone}
                className="bg-card pl-10"
                {...register("phone")}
              />
            </div>
            {errors.phone && (
              <p className="mt-1 text-xs text-destructive">
                {errors.phone.message}
              </p>
            )}
          </div>

          <div className="pt-1">
            <label className="inline-flex cursor-pointer items-center gap-2.5 select-none">
              <input
                type="checkbox"
                className="peer sr-only"
                {...register("isPrimary")}
              />
              <span
                aria-hidden="true"
                className="flex size-4 items-center justify-center rounded border border-[#d0d5dd] bg-card text-transparent transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring/40"
              >
                <Check className="size-3 stroke-[3]" />
              </span>
              <span className="text-xs font-medium text-[#344054]">
                Set as primary business location
              </span>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#f2f4f7] pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="bg-[#0d3b29] font-semibold hover:bg-primary"
            >
              {editingLocation ? "Save Location" : "Add Location"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
