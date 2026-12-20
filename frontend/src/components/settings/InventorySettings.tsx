"use client";

import { CheckCircle2, ChevronDown, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { HolidayCalendarSection } from "@/components/settings/HolidayCalendarSection";
import { HolidayModal } from "@/components/settings/HolidayModal";
import { RestockSettingsSection } from "@/components/settings/RestockSettingsSection";
import { useSettingsDirty } from "@/components/settings/SettingsDirtyContext";
import { ToggleSwitch } from "@/components/settings/ToggleSwitch";
import {
  INITIAL_RESTOCK_SETTINGS,
  type HolidayItem,
} from "@/components/settings/business-settings-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import {
  useStockSettings,
  useUpdateStockSettings,
} from "@/lib/hooks/platform/use-settings";
import type {
  HolidayFormValues,
  RestockSettingsValues,
} from "@/lib/validations/business-settings";

const UNIT_OPTIONS = [
  "Pieces (Pcs)",
  "Cartons (Ctn)",
  "Kilograms (Kg)",
  "Litres (L)",
] as const;

export function InventorySettings() {
  const settingsQuery = useStockSettings();
  const updateSettings = useUpdateStockSettings();
  const { setCardDirty } = useSettingsDirty();

  const [draftReorder, setDraftReorder] = useState<string | null>(null);
  const [draftUnit, setDraftUnit] = useState<string | null>(null);
  const [draftAlerts, setDraftAlerts] = useState<boolean | null>(null);

  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [holidayModal, setHolidayModal] = useState<{
    open: boolean;
    editing: HolidayItem | null;
  }>({ open: false, editing: null });
  const [confirmHoliday, setConfirmHoliday] = useState<HolidayItem | null>(
    null,
  );

  const [defaultsNotice, setDefaultsNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [alertsNotice, setAlertsNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);
  const [advancedNotice, setAdvancedNotice] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const serverData = settingsQuery.data;
  const defaultReorderPoint =
    draftReorder ?? String(serverData?.defaultReorderPoint ?? 10);
  const defaultUnit = draftUnit ?? serverData?.defaultUnit ?? UNIT_OPTIONS[0];
  const lowStockAlertsEnabled =
    draftAlerts ?? serverData?.lowStockAlertsEnabled ?? true;

  const parsedReorder = Number(defaultReorderPoint);
  const defaultsDirty = Boolean(
    serverData &&
      (defaultReorderPoint !== String(serverData.defaultReorderPoint) ||
        defaultUnit !== serverData.defaultUnit),
  );
  const alertsDirty = Boolean(
    serverData && lowStockAlertsEnabled !== serverData.lowStockAlertsEnabled,
  );

  useEffect(() => {
    setCardDirty("stock-defaults", defaultsDirty);
    return () => setCardDirty("stock-defaults", false);
  }, [defaultsDirty, setCardDirty]);

  useEffect(() => {
    setCardDirty("stock-alerts", alertsDirty);
    return () => setCardDirty("stock-alerts", false);
  }, [alertsDirty, setCardDirty]);

  async function handleSaveDefaults(e: React.FormEvent) {
    e.preventDefault();
    setDefaultsNotice(null);
    if (!Number.isInteger(parsedReorder) || parsedReorder < 0) {
      setDefaultsNotice({
        tone: "error",
        message: "Default low-stock level must be a non-negative whole number.",
      });
      return;
    }

    try {
      await updateSettings.mutateAsync({
        defaultReorderPoint: parsedReorder,
        defaultUnit,
      });
      setDraftReorder(null);
      setDraftUnit(null);
      setDefaultsNotice({
        tone: "success",
        message: "Defaults for new products saved.",
      });
    } catch (err) {
      setDefaultsNotice({ tone: "error", message: getErrorMessage(err) });
    }
  }

  async function handleSaveAlerts(e: React.FormEvent) {
    e.preventDefault();
    setAlertsNotice(null);
    try {
      await updateSettings.mutateAsync({
        lowStockAlertsEnabled,
      });
      setDraftAlerts(null);
      setAlertsNotice({ tone: "success", message: "Alert preference saved." });
    } catch (err) {
      setAlertsNotice({ tone: "error", message: getErrorMessage(err) });
    }
  }

  async function handleSaveRestockSettings(values: RestockSettingsValues) {
    setAdvancedNotice(null);
    try {
      await updateSettings.mutateAsync({ restockSettings: values });
      setAdvancedNotice({
        tone: "success",
        message: "Restock settings saved.",
      });
    } catch (err) {
      setAdvancedNotice({ tone: "error", message: getErrorMessage(err) });
    }
  }

  async function handleSaveHoliday(values: HolidayFormValues) {
    const existingHolidays = serverData?.holidays ?? [];
    const nextHolidays: HolidayItem[] = holidayModal.editing
      ? existingHolidays.map((h) =>
          h.id === holidayModal.editing!.id
            ? {
                ...h,
                name: values.name.trim(),
                date: values.date,
                operatingStatus: values.operatingStatus,
                note: values.note?.trim() || undefined,
              }
            : h,
        )
      : [
          ...existingHolidays,
          {
            id: crypto.randomUUID(),
            name: values.name.trim(),
            date: values.date,
            operatingStatus: values.operatingStatus,
            note: values.note?.trim() || undefined,
          },
        ];

    try {
      await updateSettings.mutateAsync({ holidays: nextHolidays });
      setHolidayModal({ open: false, editing: null });
      setAdvancedNotice({
        tone: "success",
        message: holidayModal.editing ? "Holiday updated." : "Holiday added.",
      });
    } catch (err) {
      setAdvancedNotice({ tone: "error", message: getErrorMessage(err) });
    }
  }

  async function handleDeleteHoliday() {
    if (!confirmHoliday) return;
    const existingHolidays = serverData?.holidays ?? [];
    try {
      await updateSettings.mutateAsync({
        holidays: existingHolidays.filter((h) => h.id !== confirmHoliday.id),
      });
      setAdvancedNotice({
        tone: "success",
        message: `Deleted holiday "${confirmHoliday.name}".`,
      });
    } catch (err) {
      setAdvancedNotice({ tone: "error", message: getErrorMessage(err) });
    } finally {
      setConfirmHoliday(null);
    }
  }

  if (settingsQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
        <div className="h-36 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Card 1: Defaults for new products */}
      <section className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs sm:p-6">
        <div>
          <h2 className="text-base font-bold text-[#101828]">
            Defaults for new products
          </h2>
          <p className="mt-1 text-xs text-[#667085]">
            Used as initial values when adding a new product. Each product can
            override them.
          </p>
        </div>

        {defaultsNotice && (
          <div
            role="status"
            className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
              defaultsNotice.tone === "success"
                ? "border-success/25 bg-success-soft text-success"
                : "border-danger/25 bg-danger-soft text-danger"
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{defaultsNotice.message}</span>
            </span>
            <button
              type="button"
              onClick={() => setDefaultsNotice(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer rounded p-1 hover:bg-black/5"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        <form onSubmit={handleSaveDefaults} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="default-reorder-point">
                Default low-stock level
              </Label>
              <Input
                id="default-reorder-point"
                type="number"
                min={0}
                step={1}
                value={defaultReorderPoint}
                onChange={(e) => setDraftReorder(e.target.value)}
                className="mt-1.5 min-h-11 bg-card"
              />
              <p className="mt-1 text-xs text-[#667085]">
                Pre-fills the reorder point when creating a product.
              </p>
            </div>

            <div>
              <Label htmlFor="default-unit">Default unit</Label>
              <div className="relative mt-1.5">
                <select
                  id="default-unit"
                  value={defaultUnit}
                  onChange={(e) => setDraftUnit(e.target.value)}
                  className="min-h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pl-3.5 pr-9 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-ring/20"
                >
                  {UNIT_OPTIONS.map((unit) => (
                    <option key={unit} value={unit}>
                      {unit}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]" />
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              disabled={!defaultsDirty || updateSettings.isPending}
              className="min-h-11 w-full bg-[#0d3b29] px-5 text-xs font-semibold hover:bg-primary sm:w-auto"
            >
              {updateSettings.isPending ? "Saving..." : "Save"}
            </Button>
          </div>
        </form>
      </section>

      {/* Card 2: Alerts */}
      <section className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs sm:p-6">
        <div>
          <h2 className="text-base font-bold text-[#101828]">Alerts</h2>
          <p className="mt-1 text-xs text-[#667085]">
            Control low-stock and out-of-stock warnings across the dashboard and
            app.
          </p>
        </div>

        {alertsNotice && (
          <div
            role="status"
            className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
              alertsNotice.tone === "success"
                ? "border-success/25 bg-success-soft text-success"
                : "border-danger/25 bg-danger-soft text-danger"
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{alertsNotice.message}</span>
            </span>
            <button
              type="button"
              onClick={() => setAlertsNotice(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer rounded p-1 hover:bg-black/5"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        <form onSubmit={handleSaveAlerts} className="mt-5 space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#eaecf0] p-4">
            <div>
              <p className="text-sm font-semibold text-[#101828]">
                Low-stock and out-of-stock alerts
              </p>
              <p className="mt-0.5 text-xs text-[#667085]">
                Show low-stock warnings on the dashboard and product screens.
              </p>
            </div>
            <ToggleSwitch
              checked={lowStockAlertsEnabled}
              onChange={setDraftAlerts}
              label="Low-stock and out-of-stock alerts"
            />
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              disabled={!alertsDirty || updateSettings.isPending}
              className="min-h-11 w-full bg-[#0d3b29] px-5 text-xs font-semibold hover:bg-primary sm:w-auto"
            >
              {updateSettings.isPending ? "Saving..." : "Save"}
            </Button>
          </div>
        </form>
      </section>

      {/* Advanced (collapsed by default) */}
      <section className="rounded-xl border border-[#eaecf0] bg-card shadow-2xs">
        <button
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((prev) => !prev)}
          className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 px-5 py-4 text-left sm:px-6"
        >
          <div>
            <h2 className="text-sm font-bold text-[#101828]">Advanced</h2>
            <p className="text-xs text-[#667085]">
              Restock rules and business holiday calendar.
            </p>
          </div>
          {advancedOpen ? (
            <ChevronDown className="size-4 shrink-0 text-[#667085]" />
          ) : (
            <ChevronRight className="size-4 shrink-0 text-[#667085]" />
          )}
        </button>

        {advancedOpen && (
          <div className="space-y-6 border-t border-[#f2f4f7] p-5 sm:p-6">
            {advancedNotice && (
              <div
                role="status"
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
                  advancedNotice.tone === "success"
                    ? "border-success/25 bg-success-soft text-success"
                    : "border-danger/25 bg-danger-soft text-danger"
                }`}
              >
                <span className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 shrink-0" />
                  <span>{advancedNotice.message}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAdvancedNotice(null)}
                  aria-label="Dismiss notice"
                  className="cursor-pointer rounded p-1 hover:bg-black/5"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            )}

            <RestockSettingsSection
              initialValues={
                serverData?.restockSettings ?? INITIAL_RESTOCK_SETTINGS
              }
              onSave={handleSaveRestockSettings}
            />

            <HolidayCalendarSection
              holidays={serverData?.holidays ?? []}
              onAddClick={() => setHolidayModal({ open: true, editing: null })}
              onEditClick={(holiday) =>
                setHolidayModal({ open: true, editing: holiday })
              }
              onDeleteClick={(holiday) => setConfirmHoliday(holiday)}
            />
          </div>
        )}
      </section>

      {holidayModal.open && (
        <HolidayModal
          editingHoliday={holidayModal.editing}
          onClose={() => setHolidayModal({ open: false, editing: null })}
          onSave={handleSaveHoliday}
        />
      )}

      {confirmHoliday && (
        <ConfirmDialog
          title="Delete Holiday?"
          description={`Remove "${confirmHoliday.name}" from your business holiday calendar?`}
          confirmLabel="Delete"
          onCancel={() => setConfirmHoliday(null)}
          onConfirm={handleDeleteHoliday}
        />
      )}
    </div>
  );
}
