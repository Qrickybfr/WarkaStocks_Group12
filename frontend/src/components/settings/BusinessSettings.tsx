"use client";

import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useState } from "react";
import { BusinessProfileSettings } from "@/components/settings/BusinessProfileSettings";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { LocationModal } from "@/components/settings/LocationModal";
import { LocationsSection } from "@/components/settings/LocationsSection";
import type { BusinessLocationItem } from "@/components/settings/business-settings-data";
import { getErrorMessage } from "@/lib/errors";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import {
  useCreateLocation,
  useStaffUsers,
  useUpdateLocation,
} from "@/lib/hooks/platform/use-settings";
import { cn } from "@/lib/utils";
import type { LocationFormValues } from "@/lib/validations/business-settings";

export function BusinessSettings() {
  const { allLocations, mode } = useBranches();
  const staffQuery = useStaffUsers();
  const { stockLevels } = useStock();
  const createLocation = useCreateLocation();
  const updateLocation = useUpdateLocation();

  const locations: BusinessLocationItem[] = allLocations.map((loc, idx) => {
    const staffCount = (staffQuery.data ?? []).filter(
      (u) => u.locationId === loc.id && u.isActive,
    ).length;
    const unitsInStock = stockLevels
      .filter((s) => s.locationId === loc.id)
      .reduce((acc, s) => acc + s.quantity, 0);
    return {
      id: loc.id,
      name: loc.name,
      type: loc.type,
      address: loc.address ?? "",
      phone: loc.phone ?? "",
      staffCount,
      unitsInStock,
      isPrimary: idx === 0,
      isActive: loc.isActive !== false,
    };
  });

  const [locationModal, setLocationModal] = useState<{
    open: boolean;
    editing: BusinessLocationItem | null;
  }>({ open: false, editing: null });

  const [confirmTarget, setConfirmTarget] =
    useState<BusinessLocationItem | null>(null);

  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  async function handleSaveLocation(values: LocationFormValues) {
    try {
      if (locationModal.editing) {
        const targetId = locationModal.editing.id;
        await updateLocation.mutateAsync({
          id: targetId,
          input: {
            name: values.name.trim(),
            type: values.type,
            address: values.address?.trim() || undefined,
            phone: values.phone?.trim() || undefined,
          },
        });
        setFeedback({
          tone: "success",
          message: `Updated branch "${values.name.trim()}".`,
        });
      } else {
        const created = await createLocation.mutateAsync({
          name: values.name.trim(),
          type: values.type,
          address: values.address?.trim() || undefined,
          phone: values.phone?.trim() || undefined,
          isActive: true,
        });
        setFeedback({
          tone: "success",
          message: `Added branch "${created.name}".`,
        });
      }
      setLocationModal({ open: false, editing: null });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  async function handleReactivateLocation(location: BusinessLocationItem) {
    try {
      await updateLocation.mutateAsync({
        id: location.id,
        input: { isActive: true },
      });
      setFeedback({
        tone: "success",
        message: `Reactivated branch "${location.name}".`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  async function handleConfirmDeactivate() {
    if (!confirmTarget) return;
    const target = confirmTarget;
    try {
      await updateLocation.mutateAsync({
        id: target.id,
        input: { isActive: false },
      });
      setFeedback({
        tone: "success",
        message: `Deactivated branch "${target.name}".`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    } finally {
      setConfirmTarget(null);
    }
  }

  return (
    <div className="space-y-6">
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

      <BusinessProfileSettings />

      <LocationsSection
        locations={locations}
        mode={mode}
        onAddClick={() => setLocationModal({ open: true, editing: null })}
        onEditClick={(loc) => setLocationModal({ open: true, editing: loc })}
        onDeactivateClick={(loc) => setConfirmTarget(loc)}
        onReactivateClick={handleReactivateLocation}
      />

      {locationModal.open && (
        <LocationModal
          editingLocation={locationModal.editing}
          onClose={() => setLocationModal({ open: false, editing: null })}
          onSave={handleSaveLocation}
        />
      )}

      {confirmTarget && (
        <ConfirmDialog
          title="Deactivate Branch?"
          description={`Are you sure you want to deactivate "${confirmTarget.name}"?`}
          confirmLabel="Deactivate"
          onCancel={() => setConfirmTarget(null)}
          onConfirm={handleConfirmDeactivate}
        />
      )}
    </div>
  );
}
