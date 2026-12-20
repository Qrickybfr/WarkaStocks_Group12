"use client";

import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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
  disabled: boolean;
  errorMessage: string | null;
  onConfirm: () => void;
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
  disabled,
  errorMessage,
  onConfirm,
}: SaleSummaryProps) {
  return (
    <section className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card p-4 shadow-lg lg:static lg:rounded-xl lg:border lg:p-5 lg:shadow-xs">
      <div className="space-y-4">
        {isMultiBranch && (
          <div>
            <Label htmlFor="sale-location">Branch</Label>
            <select
              id="sale-location"
              value={locationId}
              disabled={locked}
              onChange={(e) => onChangeLocation(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-75"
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
            </select>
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

        <Button
          type="button"
          disabled={disabled || saving}
          onClick={onConfirm}
          className="w-full"
        >
          {saving ? "Saving..." : "Confirm sale"}
        </Button>
      </div>
    </section>
  );
}

