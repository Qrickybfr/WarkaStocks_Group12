"use client";

import {
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  ShieldAlert,
  X,
} from "lucide-react";
import { useState } from "react";
import type { StaffMember } from "@/components/settings/staff-data";
import { Button } from "@/components/ui/button";
import {
  CURRENT_OWNER_BUSINESS_ID,
  resetStaffPasswordMock,
} from "@/lib/mock-auth-store";

export function StaffResetPasswordModal({
  member,
  onClose,
  onResetComplete,
}: {
  member: StaffMember;
  onClose: () => void;
  onResetComplete: (staffName: string) => void;
}) {
  const [step, setStep] = useState<"confirm" | "success">("confirm");
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(true);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleConfirmReset() {
    if (member.role === "BUSINESS_ADMIN") {
      setError("Owner passwords must be reset via the Forgot Password flow.");
      return;
    }

    try {
      const result = resetStaffPasswordMock({
        staffId: member.id,
        staffEmail: member.email,
        staffRole: member.role,
        businessId: member.businessId,
        requesterBusinessId: CURRENT_OWNER_BUSINESS_ID,
      });
      setTempPassword(result.tempPassword);
      setError(null);
      setStep("success");
      onResetComplete(member.fullName);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to reset staff password. Please try again.",
      );
    }
  }

  async function handleCopyPassword() {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Copy failed. Please select and copy the password manually.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-staff-pw-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#f2f4f7] pb-4">
          <div className="flex items-center gap-3">
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                step === "success"
                  ? "bg-success-soft text-success"
                  : "bg-warning-soft text-warning"
              }`}
            >
              {step === "success" ? (
                <CheckCircle2 className="size-5" aria-hidden="true" />
              ) : (
                <KeyRound className="size-5" aria-hidden="true" />
              )}
            </span>
            <div>
              <h2
                id="reset-staff-pw-title"
                className="text-base font-bold text-[#101828]"
              >
                {step === "confirm"
                  ? "Reset Staff Password?"
                  : "New Password Generated"}
              </h2>
              <p className="mt-0.5 text-xs text-[#667085]">
                {member.fullName} &bull; {member.email}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close password reset dialog"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#667085] hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
          >
            {error}
          </div>
        )}

        {step === "confirm" ? (
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-[#475467]">
              A secure, randomly generated <strong>new password</strong> will be
              created for <strong>{member.fullName}</strong> ({member.email}).
              Their previous password cannot be viewed or recovered.
            </p>

            <div className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-secondary/50 px-3.5 py-3 text-xs text-secondary-foreground">
              <Info
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <p>
                Staff passwords do <strong>not</strong> expire after 1 hour.
                Because staff cannot change their own passwords, this password
                stays active until you reset it again.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2.5 border-t border-[#f2f4f7] pt-4 sm:flex-row sm:justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleConfirmReset}
                className="w-full bg-[#0d3b29] font-semibold hover:bg-primary sm:w-auto"
              >
                Confirm Reset
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-[#475467]">
              Share this new password securely with{" "}
              <strong>{member.fullName}</strong>. This dialog is the only time
              it will be shown.
            </p>

            <div className="rounded-xl border border-[#eaecf0] bg-[#f8f9fc] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  New Staff Password
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success">
                  No 1-hour expiry
                </span>
              </div>

              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-input bg-card px-3 py-2 font-mono text-sm font-semibold tracking-wide text-[#101828]">
                  {showPassword ? tempPassword : "••••••••••••••"}
                </code>
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-input bg-card text-[#475467] hover:bg-muted"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCopyPassword}
                className="mt-3 w-full gap-1.5 font-semibold"
              >
                {copied ? (
                  <>
                    <Check className="size-3.5 text-success" />
                    <span className="text-success">Password Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span>Copy Password</span>
                  </>
                )}
              </Button>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-secondary/50 px-3.5 py-3 text-xs text-secondary-foreground">
              <ShieldAlert
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <p>
                <strong>Note:</strong> {member.fullName} can sign in directly
                with this password and does not need to change it. It remains
                active until you reset it again. (Mock frontend service — real
                backend must generate, hash, and deliver credentials securely.)
              </p>
            </div>

            <div className="flex justify-end border-t border-[#f2f4f7] pt-4">
              <Button
                type="button"
                onClick={onClose}
                className="w-full bg-[#0d3b29] font-semibold hover:bg-primary sm:w-auto"
              >
                Done
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
