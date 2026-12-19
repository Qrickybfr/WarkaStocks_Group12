import { AlertTriangle, X } from "lucide-react";
import {
  STAFF_ROLE_META,
  type StaffMember,
} from "@/components/settings/staff-data";
import { Button } from "@/components/ui/button";

export function DeactivateStaffModal({
  member,
  onCancel,
  onConfirm,
}: {
  member: StaffMember;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="deactivate-staff-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
            <AlertTriangle className="size-5" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#667085] hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        <h2
          id="deactivate-staff-title"
          className="mt-4 text-base font-bold text-[#101828]"
        >
          Deactivate Team Member?
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
          Are you sure you want to deactivate{" "}
          <strong className="text-[#101828]">{member.fullName}</strong> (
          {member.email})? They will immediately lose access to their{" "}
          <strong className="text-[#101828]">
            {STAFF_ROLE_META[member.role].label}
          </strong>{" "}
          workspace tools until you reactivate their account.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#f2f4f7] pt-4">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            Confirm Deactivate
          </Button>
        </div>
      </div>
    </div>
  );
}
