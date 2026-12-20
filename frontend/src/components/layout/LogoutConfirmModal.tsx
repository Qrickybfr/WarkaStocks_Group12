import { LogOut } from "lucide-react";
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-confirm-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
          <LogOut className="size-5" aria-hidden="true" />
        </div>

        <h2
          id="logout-confirm-title"
          className="mt-4 text-lg font-semibold tracking-tight text-foreground"
        >
          Sign out
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          You&apos;ll return to role selection and can sign back in anytime.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="min-h-11 w-full"
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirm}
            className="min-h-11 w-full"
          >
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}
