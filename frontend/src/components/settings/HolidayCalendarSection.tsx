"use client";

import { Calendar, Pencil, Plus, Trash2 } from "lucide-react";
import type { HolidayItem } from "@/components/settings/business-settings-data";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function formatHolidayDate(dateStr: string) {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

export function HolidayCalendarSection({
  holidays,
  onAddClick,
  onEditClick,
  onDeleteClick,
}: {
  holidays: HolidayItem[];
  onAddClick: () => void;
  onEditClick: (holiday: HolidayItem) => void;
  onDeleteClick: (holiday: HolidayItem) => void;
}) {
  const sorted = [...holidays].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <section className="min-w-0 rounded-xl border border-[#eaecf0] bg-card shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2f4f7] px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
            <Calendar className="size-4" />
          </span>
          <div>
            <h2 className="text-base font-bold text-[#101828]">
              Holiday Calendar
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Upcoming public holidays and special closing dates for your
              business.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={onAddClick}
          className="h-9 bg-[#0d3b29] px-4 text-xs font-semibold hover:bg-primary"
        >
          <Plus className="size-3.5" />
          <span>Add Holiday</span>
        </Button>
      </div>

      {sorted.length === 0 ? (
        <div className="px-6 py-10 text-center text-xs text-[#667085]">
          No upcoming holidays or closing dates scheduled. Click{" "}
          <strong>Add Holiday</strong> to add one.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#f2f4f7] bg-[#f9fafb] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                <th className="px-5 py-3 sm:px-6">Holiday</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Operating Status</th>
                <th className="px-5 py-3 text-right sm:px-6">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f4f7] text-xs">
              {sorted.map((holiday) => (
                <tr key={holiday.id} className="hover:bg-[#f9fafb]/80">
                  <td className="px-5 py-3.5 sm:px-6">
                    <p className="font-semibold text-[#101828]">
                      {holiday.name}
                    </p>
                    {holiday.note && (
                      <p className="mt-0.5 text-[11px] text-[#667085]">
                        {holiday.note}
                      </p>
                    )}
                  </td>

                  <td className="px-4 py-3.5 font-medium text-[#344054]">
                    {formatHolidayDate(holiday.date)}
                  </td>

                  <td className="px-4 py-3.5">
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        holiday.operatingStatus === "CLOSED"
                          ? "bg-danger-soft text-danger"
                          : "bg-warning-soft text-warning",
                      )}
                    >
                      {holiday.operatingStatus === "CLOSED"
                        ? "Closed"
                        : "Reduced Hours"}
                    </span>
                  </td>

                  <td className="px-5 py-3.5 text-right sm:px-6">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onEditClick(holiday)}
                        className="h-8 gap-1.5 px-3 text-xs font-medium"
                      >
                        <Pencil className="size-3" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => onDeleteClick(holiday)}
                        className="h-8 gap-1.5 border-danger/25 px-3 text-xs font-semibold text-danger hover:bg-danger-soft"
                      >
                        <Trash2 className="size-3" />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
