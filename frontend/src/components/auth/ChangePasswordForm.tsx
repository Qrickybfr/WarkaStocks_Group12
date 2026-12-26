"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Lock,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { WarkaLogoMark } from "@/components/auth/AuthIcons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeTempPasswordAccount } from "@/components/auth/auth-api";
import { getPendingTempEmail } from "@/lib/session-storage";
import { ROLE_HOME } from "@/lib/permissions";
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from "@/lib/validations/auth";

export function ChangePasswordForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showTemp, setShowTemp] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successRole, setSuccessRole] = useState<string | null>(null);

  const {
    register,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      email: "",
      currentTempPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  useEffect(() => {
    const pendingEmail = getPendingTempEmail();
    if (pendingEmail) {
      setValue("email", pendingEmail);
    }
  }, [setValue]);

  async function onSubmit(values: ChangePasswordFormValues) {
    setErrorMessage(null);
    const result = await changeTempPasswordAccount({
      email: values.email,
      currentTempPassword: values.currentTempPassword,
      newPassword: values.newPassword,
    });

    if (!result.ok) {
      setErrorMessage(result.error);
      return;
    }

    queryClient.clear();
    setSuccessRole(result.role ?? "REDIRECT_LOGIN");

    setTimeout(() => {
      if (result.role) {
        router.push(ROLE_HOME[result.role]);
      } else {
        router.push("/login?reason=password_changed");
      }
      router.refresh();
    }, 900);
  }

  return (
    <div className="w-full rounded-2xl border border-[#eaecf0] bg-card px-5 py-7 shadow-[0_8px_30px_rgba(16,35,26,0.06)] sm:px-9 sm:py-10">
      <div className="flex flex-col items-center text-center">
        <WarkaLogoMark />
        <div className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-warning">
          <KeyRound className="size-3.5" aria-hidden="true" />
          <span>Action Required</span>
        </div>
        <h1 className="mt-3 font-serif text-[26px] font-bold tracking-tight text-[#0d3b29]">
          Change Password
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#667085]">
          Users who signed in with a temporary password must create a strong new
          password before accessing their workspace.
        </p>
      </div>

      {successRole ? (
        <div
          role="status"
          className="mt-6 rounded-xl border border-success/25 bg-success-soft p-5 text-center"
        >
          <CheckCircle2 className="mx-auto size-8 text-success" />
          <p className="mt-2.5 text-sm font-semibold text-success">
            Password updated successfully
          </p>
          <p className="mt-1 text-xs text-success/90">
            {successRole === "REDIRECT_LOGIN"
              ? "Your temporary password has been invalidated. Redirecting to sign in\u2026"
              : "Your temporary password has been invalidated. Redirecting to your dashboard\u2026"}
          </p>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="mt-6 space-y-4"
        >
          {errorMessage && (
            <div
              role="alert"
              className="rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium leading-relaxed text-danger"
            >
              {errorMessage}
            </div>
          )}

          <div>
            <Label htmlFor="chg-email">Account Email</Label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="chg-email"
                type="email"
                autoComplete="email"
                placeholder="name@company.et"
                aria-invalid={!!errors.email}
                className="pl-10"
                {...register("email")}
              />
            </div>
            {errors.email && (
              <p className="mt-1 text-xs text-destructive">
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="chg-temp-password">
              Current Temporary Password
            </Label>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="chg-temp-password"
                type={showTemp ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter temporary password"
                aria-invalid={!!errors.currentTempPassword}
                className="pl-10 pr-10"
                {...register("currentTempPassword")}
              />
              <button
                type="button"
                onClick={() => setShowTemp((p) => !p)}
                aria-label={
                  showTemp
                    ? "Hide temporary password"
                    : "Show temporary password"
                }
                className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#667085] hover:text-foreground"
              >
                {showTemp ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
            {errors.currentTempPassword && (
              <p className="mt-1 text-xs text-destructive">
                {errors.currentTempPassword.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="chg-new-password">New Password</Label>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="chg-new-password"
                type={showNew ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Enter new strong password"
                aria-invalid={!!errors.newPassword}
                className="pl-10 pr-10"
                {...register("newPassword")}
              />
              <button
                type="button"
                onClick={() => setShowNew((p) => !p)}
                aria-label={showNew ? "Hide new password" : "Show new password"}
                className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#667085] hover:text-foreground"
              >
                {showNew ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
            {errors.newPassword && (
              <p className="mt-1 text-xs text-destructive">
                {errors.newPassword.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="chg-confirm-password">Confirm New Password</Label>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="chg-confirm-password"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter new password"
                aria-invalid={!!errors.confirmPassword}
                className="pl-10 pr-10"
                {...register("confirmPassword")}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((p) => !p)}
                aria-label={
                  showConfirm
                    ? "Hide confirm password"
                    : "Show confirm password"
                }
                className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#667085] hover:text-foreground"
              >
                {showConfirm ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </div>
            {errors.confirmPassword && (
              <p className="mt-1 text-xs text-destructive">
                {errors.confirmPassword.message}
              </p>
            )}
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#eaecf0] bg-[#f8f9fc] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#667085]">
            <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <p>
              Password policy: at least <strong>10 characters</strong> including
              uppercase, lowercase, a number, and a symbol.
            </p>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="mt-1 w-full font-semibold"
          >
            <span>Save New Password</span>
            <ArrowRight className="size-4" />
          </Button>

          <p className="pt-1 text-center text-xs text-[#667085]">
            Need a new temporary password?{" "}
            <Link
              href="/forgot-password"
              className="font-semibold text-primary hover:underline"
            >
              Request reset
            </Link>
          </p>
        </form>
      )}
    </div>
  );
}
