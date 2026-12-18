import { LogOut, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function LogoutConfirmModal({
  onCancel,
  onConfirm,
}: {
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
    >
      <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-full bg-danger-soft text-danger">
            <LogOut className="size-5" aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close logout dialog"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#667085] hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        <h2
          id="logout-confirm-title"
          className="mt-4 text-base font-bold text-[#101828]"
        >
          Log Out?
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#667085]">
          Are you sure you want to log out of your Warka Stocks account?
        </p>

        <div className="mt-6 flex flex-col-reverse gap-2.5 border-t border-[#f2f4f7] pt-4 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            className="w-full bg-destructive text-white hover:bg-destructive/90 sm:w-auto"
          >
            Yes, Log Out
          </Button>
        </div>
      </div>
    </div>
  );
}
