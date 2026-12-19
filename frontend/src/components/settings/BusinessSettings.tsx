"use client";

import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { HolidayCalendarSection } from "@/components/settings/HolidayCalendarSection";
import { HolidayModal } from "@/components/settings/HolidayModal";
import { LocationModal } from "@/components/settings/LocationModal";
import { LocationsSection } from "@/components/settings/LocationsSection";
import { RestockSettingsSection } from "@/components/settings/RestockSettingsSection";
import {
  INITIAL_HOLIDAYS,
  INITIAL_LOCATIONS,
  INITIAL_RESTOCK_SETTINGS,
  type BusinessLocationItem,
  type HolidayItem,
} from "@/components/settings/business-settings-data";
import type {
  HolidayFormValues,
  LocationFormValues,
  RestockSettingsValues,
} from "@/lib/validations/business-settings";
import { cn } from "@/lib/utils";

export function BusinessSettings() {
  const [locations, setLocations] =
    useState<BusinessLocationItem[]>(INITIAL_LOCATIONS);
  const [holidays, setHolidays] = useState<HolidayItem[]>(INITIAL_HOLIDAYS);
  const [restockSettings, setRestockSettings] =
    useState<RestockSettingsValues>(INITIAL_RESTOCK_SETTINGS);

  const [locationModal, setLocationModal] = useState<{
    open: boolean;
    editing: BusinessLocationItem | null;
  }>({ open: false, editing: null });

  const [holidayModal, setHolidayModal] = useState<{
    open: boolean;
    editing: HolidayItem | null;
  }>({ open: false, editing: null });

  const [confirmState, setConfirmState] = useState<
    | { kind: "deactivate-location"; target: BusinessLocationItem }
    | { kind: "delete-holiday"; target: HolidayItem }
    | null
  >(null);

  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  function handleSaveLocation(values: LocationFormValues) {
    if (locationModal.editing) {
      const targetId = locationModal.editing.id;
      setLocations((prev) =>
        prev.map((item) => {
          if (item.id === targetId) {
            return {
              ...item,
              name: values.name.trim(),
              type: values.type,
              address: values.address.trim(),
              isPrimary: values.isPrimary,
            };
          }
          return values.isPrimary ? { ...item, isPrimary: false } : item;
        }),
      );
      setFeedback({
        tone: "success",
        message: `Updated location "${values.name.trim()}".`,
      });
    } else {
      const created: BusinessLocationItem = {
        id: `loc-${Date.now()}`,
        name: values.name.trim(),
        type: values.type,
        address: values.address.trim(),
        isPrimary: values.isPrimary,
        isActive: true,
      };
      setLocations((prev) => {
        const base = values.isPrimary
          ? prev.map((l) => ({ ...l, isPrimary: false }))
          : prev;
        return [...base, created];
      });
      setFeedback({
        tone: "success",
        message: `Added location "${created.name}".`,
      });
    }
    setLocationModal({ open: false, editing: null });
  }

  function handleRequestDeactivateLocation(location: BusinessLocationItem) {
    if (location.isPrimary) {
      setFeedback({
        tone: "error",
        message:
          "Cannot deactivate the primary location. Edit another location and set it as primary first.",
      });
      return;
    }
    setConfirmState({ kind: "deactivate-location", target: location });
  }

  function handleReactivateLocation(location: BusinessLocationItem) {
    setLocations((prev) =>
      prev.map((l) => (l.id === location.id ? { ...l, isActive: true } : l)),
    );
    setFeedback({
      tone: "success",
      message: `Reactivated location "${location.name}".`,
    });
  }

  function handleSaveHoliday(values: HolidayFormValues) {
    if (holidayModal.editing) {
      const targetId = holidayModal.editing.id;
      setHolidays((prev) =>
        prev.map((h) =>
          h.id === targetId
            ? {
                ...h,
                name: values.name.trim(),
                date: values.date,
                operatingStatus: values.operatingStatus,
                note: values.note?.trim() || undefined,
              }
            : h,
        ),
      );
      setFeedback({
        tone: "success",
        message: `Updated holiday "${values.name.trim()}".`,
      });
    } else {
      const created: HolidayItem = {
        id: `hol-${Date.now()}`,
        name: values.name.trim(),
        date: values.date,
        operatingStatus: values.operatingStatus,
        note: values.note?.trim() || undefined,
      };
      setHolidays((prev) => [...prev, created]);
      setFeedback({
        tone: "success",
        message: `Added holiday "${created.name}".`,
      });
    }
    setHolidayModal({ open: false, editing: null });
  }

  function handleSaveRestockSettings(values: RestockSettingsValues) {
    setRestockSettings(values);
    setFeedback({
      tone: "success",
      message:
        "Restock settings updated for your current session (not permanently saved without backend connection).",
    });
  }

  function handleConfirmDestructive() {
    if (!confirmState) return;
    if (confirmState.kind === "deactivate-location") {
      const target = confirmState.target;
      setLocations((prev) =>
        prev.map((l) => (l.id === target.id ? { ...l, isActive: false } : l)),
      );
      setFeedback({
        tone: "success",
        message: `Deactivated location "${target.name}".`,
      });
    } else {
      const target = confirmState.target;
      setHolidays((prev) => prev.filter((h) => h.id !== target.id));
      setFeedback({
        tone: "success",
        message: `Deleted holiday "${target.name}".`,
      });
    }
    setConfirmState(null);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-[#101828]">
            Business Settings
          </h2>
          <p className="mt-0.5 text-sm text-[#667085]">
            Manage your business locations, holidays, and restocking
            preferences.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium",
            feedback.tone === "success"
              ? "border-success/25 bg-success-soft text-success"
              : "border-danger/25 bg-danger-soft text-danger",
          )}
        >
          <span className="flex items-center gap-2">
            {feedback.tone === "success" ? (
              <CheckCircle2 className="size-4 shrink-0" />
            ) : (
              <AlertCircle className="size-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer rounded p-1 hover:bg-black/5"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Section 1: Business Locations */}
      <LocationsSection
        locations={locations}
        onAddClick={() => setLocationModal({ open: true, editing: null })}
        onEditClick={(loc) => setLocationModal({ open: true, editing: loc })}
        onDeactivateClick={handleRequestDeactivateLocation}
        onReactivateClick={handleReactivateLocation}
      />

      {/* Section 2: Holiday Calendar */}
      <HolidayCalendarSection
        holidays={holidays}
        onAddClick={() => setHolidayModal({ open: true, editing: null })}
        onEditClick={(hol) => setHolidayModal({ open: true, editing: hol })}
        onDeleteClick={(hol) =>
          setConfirmState({ kind: "delete-holiday", target: hol })
        }
      />

      {/* Section 3: Restock Settings */}
      <RestockSettingsSection
        initialValues={restockSettings}
        onSave={handleSaveRestockSettings}
      />

      <div className="flex items-start gap-2 rounded-xl border border-[#eaecf0] bg-card px-4 py-3 text-xs text-[#667085]">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>
          Preview mode: changes are stored in frontend component state during
          this session and will connect to backend persistence later.
        </p>
      </div>

      {locationModal.open && (
        <LocationModal
          editingLocation={locationModal.editing}
          onClose={() => setLocationModal({ open: false, editing: null })}
          onSave={handleSaveLocation}
        />
      )}

      {holidayModal.open && (
        <HolidayModal
          editingHoliday={holidayModal.editing}
          onClose={() => setHolidayModal({ open: false, editing: null })}
          onSave={handleSaveHoliday}
        />
      )}

      {confirmState && (
        <ConfirmDialog
          title={
            confirmState.kind === "deactivate-location"
              ? "Deactivate Business Location?"
              : "Delete Holiday?"
          }
          description={
            confirmState.kind === "deactivate-location"
              ? `Are you sure you want to deactivate "${confirmState.target.name}"? Staff will no longer be able to assign new orders to this location until it is reactivated.`
              : `Are you sure you want to delete "${confirmState.target.name}" from your business holiday calendar?`
          }
          confirmLabel={
            confirmState.kind === "deactivate-location"
              ? "Deactivate Location"
              : "Delete Holiday"
          }
          onCancel={() => setConfirmState(null)}
          onConfirm={handleConfirmDestructive}
        />
      )}
    </div>
  );
}
