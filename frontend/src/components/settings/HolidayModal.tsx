"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Calendar, ChevronDown, X } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import type { HolidayItem } from "@/components/settings/business-settings-data";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  holidaySchema,
  type HolidayFormValues,
} from "@/lib/validations/business-settings";

export function HolidayModal({
  editingHoliday,
  onClose,
  onSave,
}: {
  editingHoliday: HolidayItem | null;
  onClose: () => void;
  onSave: (values: HolidayFormValues) => void;
}) {
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<HolidayFormValues>({
    resolver: zodResolver(holidaySchema),
    defaultValues: editingHoliday
      ? {
          name: editingHoliday.name,
          date: editingHoliday.date,
          operatingStatus: editingHoliday.operatingStatus,
          note: editingHoliday.note ?? "",
        }
      : {
          name: "",
          date: "",
          operatingStatus: "CLOSED",
          note: "",
        },
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="holiday-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#f2f4f7] pb-4">
          <div>
            <h3
              id="holiday-modal-title"
              className="text-base font-bold text-[#101828]"
            >
              {editingHoliday ? "Edit Holiday" : "Add Holiday"}
            </h3>
            <p className="mt-0.5 text-xs text-[#667085]">
              Specify a holiday or special closing date and operating status.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close holiday modal"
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
            <Label htmlFor="hol-name">
              Holiday Name <span className="text-destructive">*</span>
            </Label>
            <div className="relative mt-1.5">
              <Calendar
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="hol-name"
                type="text"
                placeholder="e.g. Ethiopian New Year (Enkutatash)"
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="hol-date">
                Date <span className="text-destructive">*</span>
              </Label>
              <Controller
                control={control}
                name="date"
                render={({ field }) => (
                  <DatePicker
                    id="hol-date"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    aria-invalid={!!errors.date}
                    className="mt-1.5"
                  />
                )}
              />
              {errors.date && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.date.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="hol-status">
                Operating Status <span className="text-destructive">*</span>
              </Label>
              <div className="relative mt-1.5">
                <select
                  id="hol-status"
                  className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pl-3.5 pr-9 text-sm text-foreground outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-ring/20"
                  {...register("operatingStatus")}
                >
                  <option value="CLOSED">Closed</option>
                  <option value="REDUCED_HOURS">Reduced Hours</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          <div>
            <Label htmlFor="hol-note">Note (Optional)</Label>
            <Input
              id="hol-note"
              type="text"
              placeholder="e.g. Showrooms open until 1:00 PM"
              className="mt-1.5 bg-card"
              {...register("note")}
            />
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
              {editingHoliday ? "Save Holiday" : "Add Holiday"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
