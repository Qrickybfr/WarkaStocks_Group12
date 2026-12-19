"use client";

import { ArrowRight, CheckCircle2, Eye, EyeOff, Info, Lock, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SecuritySettings() {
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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!currentPassword) {
      setFeedback({
        tone: "error",
        message: "Please enter your current password.",
      });
      return;
    }
    if (newPassword.length < 10) {
      setFeedback({
        tone: "error",
        message: "New password must be at least 10 characters.",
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

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setFeedback({
      tone: "success",
      message: "Password updated successfully.",
    });
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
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

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#eaecf0] bg-card p-6 shadow-2xs sm:p-8"
      >
        <div>
          <h2 className="text-base font-bold text-[#101828]">
            Password &amp; Authentication
          </h2>
          <p className="mt-1 text-xs text-[#667085]">
            Manage your password and protect your workspace login.
          </p>
        </div>

        <div className="mt-6 space-y-4">
          <div>
            <Label htmlFor="sec-current">Current Password</Label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
              <Input
                id="sec-current"
                type={showCurrent ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
                className="bg-[#f8f9fc] pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((p) => !p)}
                aria-label="Toggle current password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#667085]"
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
            <Label htmlFor="sec-new">New Password</Label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
              <Input
                id="sec-new"
                type={showNew ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="bg-[#f8f9fc] pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowNew((p) => !p)}
                aria-label="Toggle new password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#667085]"
              >
                {showNew ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
          </div>

          <div>
            <Label htmlFor="sec-confirm">Confirm New Password</Label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
              <Input
                id="sec-confirm"
                type={showConfirm ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="bg-[#f8f9fc] pl-10 pr-10"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label="Toggle confirm password visibility"
                className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-[#667085]"
              >
                {showConfirm ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
          </div>

          <p className="inline-flex items-center gap-1.5 text-[11px] text-[#667085]">
            <Info className="size-3.5 text-[#98a2b3]" />
            <span>
              Password must be at least 10 characters with numbers and symbols.
            </span>
          </p>
        </div>

        <Button
          type="submit"
          className="mt-6 h-10 bg-[#0d3b29] px-5 text-xs font-semibold hover:bg-primary"
        >
          <span>Update Password</span>
          <ArrowRight className="size-3.5" />
        </Button>
      </form>
    </div>
  );
}
