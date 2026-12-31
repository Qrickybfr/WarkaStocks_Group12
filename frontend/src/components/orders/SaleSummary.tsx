"use client";

import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { formatMoney, formatQuantity } from "@/lib/formatters";
import type { Location } from "@/types/platform";

interface SaleSummaryProps {
  locations: Location[];
  locationId: string;
  locked?: boolean;
  isMultiBranch?: boolean;
  onChangeLocation: (locationId: string) => void;
  itemCount: number;
  total: string;
  saving: boolean;
  canSave: boolean;
  canConfirm: boolean;
  isEditing?: boolean;
  errorMessage: string | null;
  onConfirm: () => void;
  onSavePending: () => void;
}

export function SaleSummary({
  locations,
  locationId,
  locked = false,
  isMultiBranch = false,
  onChangeLocation,
  itemCount,
  total,
  saving,
  canSave,
  canConfirm,
  isEditing = false,
  errorMessage,
  onConfirm,
  onSavePending,
}: SaleSummaryProps) {
  return (
    <section className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card p-4 shadow-lg lg:static lg:rounded-xl lg:border lg:p-5 lg:shadow-xs">
      <div className="space-y-4">
        {isMultiBranch && (
          <div>
            <Label htmlFor="sale-location">Branch</Label>
            <Select
              id="sale-location"
              value={locationId}
              disabled={locked}
              onValueChange={onChangeLocation}
              className="mt-1.5"
            >
              {locations.length === 0 ? (
                <option value="">No branches available</option>
              ) : (
                locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))
              )}
            </Select>
          </div>
        )}

        <div className="space-y-1.5 border-t border-border pt-3 text-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Items</span>
            <span>{formatQuantity(itemCount)}</span>
          </div>
          <div className="flex items-center justify-between text-base font-semibold text-foreground">
            <span>Total</span>
            <span>{formatMoney(total)}</span>
          </div>
        </div>

        {errorMessage && <ErrorMessage message={errorMessage} />}

        {isEditing ? (
          <Button
            type="button"
            disabled={!canSave || saving}
            onClick={onSavePending}
            className="w-full"
          >
            {saving ? "Saving..." : "Save changes"}
          </Button>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              disabled={!canSave || saving}
              onClick={onSavePending}
            >
              Save as pending
            </Button>
            <Button
              type="button"
              disabled={!canConfirm || saving}
              onClick={onConfirm}
              className="order-first sm:order-last"
            >
              {saving ? "Saving..." : "Confirm sale"}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

