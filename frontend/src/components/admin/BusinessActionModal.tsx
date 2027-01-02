import { Ban, RotateCcw, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { BusinessApplicationRecord } from "@/types/admin";
import { cn } from "@/lib/utils";

export type BusinessActionType = "suspend" | "reactivate" | "close";

const ACTION_COPY: Record<
  BusinessActionType,
  {
    title: string;
    description: (name: string) => string;
    confirmLabel: string;
    tone: "primary" | "danger";
    Icon: typeof Ban;
  }
> = {
  suspend: {
    title: "Suspend Business Account?",
    description: (name) =>
      `Suspending ${name} blocks the owner and all staff from accessing their workspace until reactivated.`,
    confirmLabel: "Suspend Business",
    tone: "danger",
    Icon: Ban,
  },
  close: {
    title: "Close Account and Delete Its Data?",
    description: (name) =>
      `Nobody from ${name} can sign in from now on. After the waiting time, all its products, stock, sales, customers and staff accounts are deleted for good. Until then, Reactivate undoes this. If the business wants to keep its records, have the owner export the reports first.`,
    confirmLabel: "Close Account",
    tone: "danger",
    Icon: Trash2,
  },
  reactivate: {
    title: "Reactivate Business Account?",
    description: (name) =>
      `Reactivating ${name} restores Active status and allows the business team to sign in again.`,
    confirmLabel: "Reactivate Business",
    tone: "primary",
    Icon: RotateCcw,
  },
};

export function BusinessActionModal({
  business,
  action,
  isPending = false,
  onCancel,
  onConfirm,
}: {
  business: BusinessApplicationRecord;
  action: BusinessActionType;
  isPending?: boolean;
  onCancel: () => void;
  onConfirm: (confirmName: string) => void;
}) {
  const [typedName, setTypedName] = useState("");
  const businessName = business.businessName ?? business.legalCompanyName;
  const nameMissing =
    action === "close" && typedName.trim() !== businessName.trim();
  const meta = ACTION_COPY[action];
  const Icon = meta.Icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-action-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between">
          <div
            className={cn(
              "flex size-11 shrink-0 items-center justify-center rounded-full",
              meta.tone === "primary"
                ? "bg-success-soft text-success"
                : "bg-danger-soft text-danger",
            )}
          >
            <Icon className="size-5" />
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-[#667085] hover:bg-[#f2f4f7]"
          >
            <X className="size-5" />
          </button>
        </div>

        <h2
          id="business-action-title"
          className="mt-4 text-base font-bold text-[#101828]"
        >
          {meta.title}
        </h2>

        <p className="mt-1.5 text-xs leading-relaxed text-[#667085]">
          {meta.description(business.legalCompanyName)}
        </p>

        <div className="mt-4 rounded-xl border border-[#eaecf0] bg-[#f8f9fc] px-3.5 py-2.5 text-xs">
          <div className="flex justify-between gap-3">
            <span className="text-[#667085]">Owner</span>
            <span className="font-semibold text-[#101828]">
              {business.firstName} {business.lastName}
            </span>
          </div>

          <div className="mt-1 flex justify-between gap-3">
            <span className="text-[#667085]">Email</span>
            <span className="text-[#344054]">{business.workEmail}</span>
          </div>
        </div>

        {action === "close" && (
          <label className="mt-4 block text-xs text-[#344054]">
            Type <strong>{businessName}</strong> to confirm
            <Input
              value={typedName}
              onChange={(event) => setTypedName(event.target.value)}
              autoComplete="off"
              className="mt-1.5"
            />
          </label>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-[#f2f4f7] pt-4">
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={onCancel}
          >
            Cancel
          </Button>

          <Button
            type="button"
            disabled={isPending || nameMissing}
            onClick={() => onConfirm(typedName.trim())}
            className={cn(
              meta.tone === "danger"
                ? "bg-destructive text-white hover:bg-destructive/90"
                : "bg-[#0d3b29] text-white hover:bg-primary",
            )}
          >
            {isPending ? "Saving..." : meta.confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}