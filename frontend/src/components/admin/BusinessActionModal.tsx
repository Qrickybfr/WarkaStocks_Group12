import { Ban, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BusinessApplicationRecord } from "@/lib/business-applications-store";
import { cn } from "@/lib/utils";

export type BusinessActionType = "suspend" | "reactivate";

export function BusinessActionModal({
  business,
  action,
  onCancel,
  onConfirm,
}: {
  business: BusinessApplicationRecord;
  action: BusinessActionType;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const isSuspend = action === "suspend";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-action-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-full",
              isSuspend
                ? "bg-danger-soft text-danger"
                : "bg-success-soft text-success",
            )}
          >
            {isSuspend ? (
              <Ban className="size-5" />
            ) : (
              <RotateCcw className="size-5" />
            )}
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
          id="business-action-title"
          className="mt-4 text-base font-bold text-[#101828]"
        >
          {isSuspend ? "Suspend Business Account?" : "Reactivate Business Account?"}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
          {isSuspend
            ? `Suspending ${business.legalCompanyName} blocks the owner and all staff from accessing their workspace until reactivated.`
            : `Reactivating ${business.legalCompanyName} restores Active status and allows the business team to sign in again.`}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#f2f4f7] pt-4">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            className={
              isSuspend
                ? "bg-destructive text-white hover:bg-destructive/90"
                : "bg-[#0d3b29] text-white hover:bg-primary"
            }
          >
            {isSuspend ? "Suspend Business" : "Reactivate Business"}
          </Button>
        </div>
      </div>
    </div>
  );
}
