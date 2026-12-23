"use client";

import { CheckCircle2, Eye, EyeOff, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useSettingsDirty } from "@/components/settings/SettingsDirtyContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { useChangeOwnerPassword } from "@/lib/hooks/platform/use-settings";
import { passwordPolicySchema } from "@/lib/validations/auth";

export function SecuritySettings() {
  const changePassword = useChangeOwnerPassword();
  const { setCardDirty } = useSettingsDirty();

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const isDirty = Boolean(currentPassword || newPassword || confirmPassword);

  useEffect(() => {
    setCardDirty("account-password", isDirty);
    return () => setCardDirty("account-password", false);
  }, [isDirty, setCardDirty]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!currentPassword) {
      setFeedback({
        tone: "error",
        message: "Please enter your current password.",
      });
      return;
    }

    const parsed = passwordPolicySchema.safeParse(newPassword);
    if (!parsed.success) {
      setFeedback({
        tone: "error",
        message:
          parsed.error.issues[0]?.message ??
          "New password does not meet password requirements.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setFeedback({
        tone: "error",
        message: "New password and confirmation do not match.",
      });
      return;
    }

    try {
      await changePassword.mutateAsync({
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setFeedback({
        tone: "success",
        message: "Password updated successfully.",
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message:
          err instanceof Error && err.message ? err.message : getErrorMessage(err),
      });
    }
  }

  return (
    <section className="mx-auto w-full max-w-lg rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs sm:p-6">
        <div>
          <h2 className="text-base font-bold text-[#101828]">
            Change my password
          </h2>
          <p className="mt-1 text-xs text-[#667085]">
            Update the password for your Business Owner account.
          </p>
        </div>

        {feedback && (
          <div
            role="status"
            className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
              feedback.tone === "success"
                ? "border-success/25 bg-success-soft text-success"
                : "border-danger/25 bg-danger-soft text-danger"
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{feedback.message}</span>
            </span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notice"
              className="cursor-pointer rounded p-1 hover:bg-black/5"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <Label htmlFor="acct-current-pw">Current password</Label>
            <div className="relative mt-1.5">
              <Input
                id="acct-current-pw"
                type={showCurrent ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="min-h-11 bg-card pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label={
                  showCurrent ? "Hide current password" : "Show current password"
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-muted-foreground hover:text-foreground"
              >
                {showCurrent ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <Label htmlFor="acct-new-pw">New password</Label>
            <div className="relative mt-1.5">
              <Input
                id="acct-new-pw"
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="min-h-11 bg-card pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label={
                  showNew ? "Hide new password" : "Show new password"
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-muted-foreground hover:text-foreground"
              >
                {showNew ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
            <p className="mt-1 text-xs text-[#667085]">
              At least 10 characters with uppercase, lowercase, number, and
              symbol.
            </p>
          </div>

          <div>
            <Label htmlFor="acct-confirm-pw">Confirm new password</Label>
            <div className="relative mt-1.5">
              <Input
                id="acct-confirm-pw"
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="min-h-11 bg-card pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={
                  showConfirm
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-muted-foreground hover:text-foreground"
              >
                {showConfirm ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              disabled={!isDirty || changePassword.isPending}
              className="min-h-11 w-full bg-[#0d3b29] px-5 text-xs font-semibold hover:bg-primary sm:w-auto"
            >
              {changePassword.isPending ? "Saving..." : "Save"}
            </Button>
          </div>
        </form>
      </section>
  );
}
