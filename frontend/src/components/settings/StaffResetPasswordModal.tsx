"use client";

import { KeyRound } from "lucide-react";
import { useState } from "react";
import type { StaffMember } from "@/components/settings/staff-data";
import { TemporaryPasswordPanel } from "@/components/settings/TemporaryPasswordPanel";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";
import { useResetStaffPassword } from "@/lib/hooks/platform/use-settings";

export function StaffResetPasswordModal({
  member,
  onClose,
  onResetComplete,
}: {
  member: StaffMember;
  onClose: () => void;
  onResetComplete: (staffName: string) => void;
}) {
  const resetPassword = useResetStaffPassword();
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(
    null,
  );
  const [hasCopied, setHasCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleExplicitClose() {
    setTemporaryPassword(null);
    setHasCopied(false);
    setError(null);
    onClose();
  }

  function handleDialogOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      if (temporaryPassword && !hasCopied) {
        return;
      }
      handleExplicitClose();
    }
  }

  async function handleConfirmReset() {
    setError(null);
    try {
      const result = await resetPassword.mutateAsync(member.id);
      setTemporaryPassword(result.temporaryPassword);
      onResetComplete(member.fullName);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : getErrorMessage(err),
      );
    }
  }

  return (
    <Dialog
      open
      onOpenChange={handleDialogOpenChange}
      title={temporaryPassword ? "New temporary password" : "Reset password"}
      description={
        temporaryPassword
          ? "Share this new temporary password with the employee."
          : undefined
      }
    >
      {temporaryPassword ? (
        <TemporaryPasswordPanel
          employeeName={member.fullName}
          employeeEmail={member.email}
          temporaryPassword={temporaryPassword}
          onCopy={() => setHasCopied(true)}
          onClose={handleExplicitClose}
        />
      ) : (
        <div className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {error}
            </div>
          )}

          <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/50 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
              <KeyRound className="size-5" aria-hidden="true" />
            </span>
            <p className="text-sm text-foreground">
              Generate a new password for{" "}
              <span className="font-semibold">{member.fullName}</span>? Their
              current password will stop working immediately.
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={handleExplicitClose}
              disabled={resetPassword.isPending}
              className="min-h-11"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void handleConfirmReset()}
              disabled={resetPassword.isPending}
              className="min-h-11"
            >
              {resetPassword.isPending ? "Generating..." : "Reset password"}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
