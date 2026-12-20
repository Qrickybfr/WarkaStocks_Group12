"use client";

import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { Location } from "@/types/platform";

export type DatePreset = "today" | "7d" | "30d" | "month" | "custom";

export interface ReportDateRange {
  from: string;
  to: string;
}

const ADDIS_TIME_ZONE = "Africa/Addis_Ababa";

export function getAddisDateString(offsetDays = 0): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + offsetDays);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ADDIS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function getPresetRange(preset: Exclude<DatePreset, "custom">): ReportDateRange {
  const today = getAddisDateString(0);
  if (preset === "today") {
    return { from: today, to: today };
  }
  if (preset === "7d") {
    return { from: getAddisDateString(-6), to: today };
  }
  if (preset === "30d") {
    return { from: getAddisDateString(-29), to: today };
  }
  return { from: `${today.slice(0, 8)}01`, to: today };
}

interface ReportToolbarProps {
  showDateRange?: boolean;
  showLocationFilter?: boolean;
  dateRange?: ReportDateRange;
  onDateRangeChange?: (range: ReportDateRange) => void;
  locations?: Location[];
  locationId?: string;
  onLocationChange?: (locationId: string) => void;
  isLoading?: boolean;
  hasData?: boolean;
  onExportCsv?: () => void;
  onExportPdf?: () => void;
}

export function ReportToolbar({
  showDateRange = false,
  showLocationFilter = false,
  dateRange,
  onDateRangeChange,
  locations = [],
  locationId = "",
  onLocationChange,
  isLoading = false,
  hasData = false,
  onExportCsv,
  onExportPdf,
}: ReportToolbarProps) {
  const [preset, setPreset] = useState<DatePreset>("30d");
  const currentRange = dateRange ?? getPresetRange("30d");
  const rangeError =
    currentRange.from &&
    currentRange.to &&
    currentRange.from > currentRange.to
      ? "From date cannot be after To date."
      : null;

  function applyPreset(nextPreset: Exclude<DatePreset, "custom">) {
    setPreset(nextPreset);
    onDateRangeChange?.(getPresetRange(nextPreset));
  }

  const exportDisabled = isLoading || !hasData;

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-end justify-between gap-3">
        {showDateRange && (
          <div className="flex flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "today", label: "Today" },
                  { id: "7d", label: "Last 7 days" },
                  { id: "30d", label: "Last 30 days" },
                  { id: "month", label: "This month" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => applyPreset(item.id)}
                  className={cn(
                    "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    preset === item.id
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-background text-muted-foreground hover:bg-accent",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 sm:max-w-md">
              <div>
                <Label htmlFor="report-date-from">From</Label>
                <DatePicker
                  id="report-date-from"
                  value={currentRange.from}
                  onChange={(val) => {
                    setPreset("custom");
                    onDateRangeChange?.({
                      ...currentRange,
                      from: val,
                    });
                  }}
                  placeholder="From date"
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="report-date-to">To</Label>
                <DatePicker
                  id="report-date-to"
                  value={currentRange.to}
                  onChange={(val) => {
                    setPreset("custom");
                    onDateRangeChange?.({
                      ...currentRange,
                      to: val,
                    });
                  }}
                  placeholder="To date"
                  className="mt-1"
                />
              </div>
            </div>

            {rangeError && (
              <p className="text-xs font-medium text-danger" role="alert">
                {rangeError}
              </p>
            )}
          </div>
        )}

        {showLocationFilter && (
          <div className="w-full sm:max-w-xs">
            <Label htmlFor="report-location-filter">Branch</Label>
            <select
              id="report-location-filter"
              value={locationId}
              onChange={(e) => onLocationChange?.(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <option value="">All branches</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button
            type="button"
            variant="outline"
            disabled={exportDisabled || !onExportCsv}
            onClick={onExportCsv}
            className="flex-1 sm:flex-initial"
          >
            <Download className="size-4" aria-hidden="true" />
            <span>Export CSV</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={exportDisabled || !onExportPdf}
            onClick={onExportPdf}
            className="flex-1 sm:flex-initial"
          >
            <Printer className="size-4" aria-hidden="true" />
            <span>Export PDF</span>
          </Button>
        </div>
      </div>
    </div>
  );
}

