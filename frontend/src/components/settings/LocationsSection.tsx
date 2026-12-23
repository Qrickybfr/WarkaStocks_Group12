"use client";

import {
  Building2,
  MapPin,
  Package,
  Pencil,
  Phone,
  Plus,
  Power,
  Users,
} from "lucide-react";
import type { BusinessLocationItem } from "@/components/settings/business-settings-data";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function LocationsSection({
  locations,
  mode = "single",
  onAddClick,
  onEditClick,
  onDeactivateClick,
  onReactivateClick,
}: {
  locations: BusinessLocationItem[];
  mode?: "single" | "multi";
  onAddClick: () => void;
  onEditClick: (location: BusinessLocationItem) => void;
  onDeactivateClick: (location: BusinessLocationItem) => void;
  onReactivateClick: (location: BusinessLocationItem) => void;
}) {
  const inactiveBranches = locations.filter((l) => !l.isActive);
  const showSingleNote = mode === "single" && inactiveBranches.length === 0;

  return (
    <section className="min-w-0 rounded-xl border border-[#eaecf0] bg-card shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2f4f7] px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
            <Building2 className="size-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#101828]">Branches</h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Manage your showrooms and depots.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={onAddClick}
          className="min-h-10 bg-[#0d3b29] px-4 text-xs font-semibold hover:bg-primary"
        >
          <Plus className="size-3.5" />
          <span>Add branch</span>
        </Button>
      </div>

      {showSingleNote ? (
        <div className="flex flex-col items-start justify-between gap-3 px-5 py-6 sm:flex-row sm:items-center sm:px-6">
          <p className="text-sm text-[#667085]">
            Your business works from one location. Add a branch to track stock
            and sales by branch.
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={onAddClick}
            className="min-h-10 shrink-0 text-xs font-semibold"
          >
            <Plus className="size-3.5" />
            <span>Add branch</span>
          </Button>
        </div>
      ) : (
        <div className="divide-y divide-[#f2f4f7]">
          {locations.map((loc) => (
            <div
              key={loc.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-6"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-[#101828]">
                    {loc.name}
                  </p>
                  <span className="rounded-md border border-[#e4e7ec] bg-[#f8f9fc] px-2 py-0.5 text-[10px] font-medium text-[#475467]">
                    {loc.type === "SHOWROOM" ? "Showroom" : "Depot"}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      loc.isActive
                        ? "bg-success-soft text-success"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        loc.isActive ? "bg-success" : "bg-muted-foreground",
                      )}
                    />
                    {loc.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#667085]">
                  {loc.address && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5 shrink-0 text-[#98a2b3]" />
                      <span>{loc.address}</span>
                    </span>
                  )}
                  {loc.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3.5 shrink-0 text-[#98a2b3]" />
                      <span>{loc.phone}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5 shrink-0 text-[#98a2b3]" />
                    <span>{loc.staffCount ?? 0} staff</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Package className="size-3.5 shrink-0 text-[#98a2b3]" />
                    <span>{loc.unitsInStock ?? 0} units in stock</span>
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onEditClick(loc)}
                  className="h-9 gap-1.5 px-3 text-xs font-medium"
                >
                  <Pencil className="size-3" />
                  <span>Edit</span>
                </Button>

                {loc.isActive ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onDeactivateClick(loc)}
                    className="h-9 gap-1.5 border-danger/25 px-3 text-xs font-semibold text-danger hover:bg-danger-soft"
                  >
                    <Power className="size-3" />
                    <span>Deactivate</span>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onReactivateClick(loc)}
                    className="h-9 gap-1.5 border-primary/25 px-3 text-xs font-semibold text-primary hover:bg-secondary"
                  >
                    <Power className="size-3" />
                    <span>Reactivate</span>
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
