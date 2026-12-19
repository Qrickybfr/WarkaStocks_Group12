"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, CheckCircle2, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { WarkaLogoMark } from "@/components/auth/AuthIcons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createOwnerResetRequest } from "@/lib/mock-auth-store";
import {
  forgotPasswordSchema,
  type ForgotPasswordFormValues,
} from "@/lib/validations/auth";

export function ForgotPasswordForm() {
  const [submitted, setSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotPasswordFormValues) {
    setErrorMessage(null);
    try {
      await new Promise((resolve) => setTimeout(resolve, 450));
      createOwnerResetRequest(values.email);
      setSubmitted(true);
    } catch {
      setErrorMessage(
        "Unable to submit your password reset request right now. Please try again.",
      );
    }
  }

  return (
    <div className="w-full rounded-2xl border border-[#eaecf0] bg-card px-5 py-7 shadow-[0_8px_30px_rgba(16,35,26,0.06)] sm:px-9 sm:py-10">
      <div className="flex flex-col items-center text-center">
        <WarkaLogoMark />
        <h1 className="mt-4 font-serif text-[26px] font-bold tracking-tight text-[#0d3b29]">
          Forgot Password
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#667085]">
          Business Owners can submit a password reset request here. Our
          administration team will verify your identity before issuing a
          temporary password.
        </p>
      </div>

      {submitted ? (
        <div className="mt-6 space-y-5">
          <div
            role="status"
            className="rounded-xl border border-success/25 bg-success-soft p-4 text-center"
          >
            <CheckCircle2
              className="mx-auto size-8 text-success"
              aria-hidden="true"
            />
            <p className="mt-3 text-xs font-medium leading-relaxed text-success sm:text-[13px]">
              Your password reset request has been submitted successfully. Our
              administration team will review your request and provide further
              instructions.
            </p>
          </div>

          <p className="text-center text-[11px] leading-relaxed text-[#667085]">
            Note: For security, no temporary password is generated immediately.
            A Super Admin must review and approve your request first. (Mock
            frontend service — request is visible in Super Admin &rarr;
            Businesses &rarr; Password Reset Requests.)
          </p>

          <Link
            href="/login?role=BUSINESS_ADMIN"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            <ArrowLeft className="size-4" />
            <span>Back to Login</span>
          </Link>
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
              className="rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {errorMessage}
            </div>
          )}

          <div>
            <Label htmlFor="owner-reset-email">Registered Business Email</Label>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="owner-reset-email"
                type="email"
                autoComplete="email"
                placeholder="owner@yourbusiness.et"
                aria-invalid={!!errors.email}
                aria-describedby={
                  errors.email ? "owner-reset-email-error" : undefined
                }
                className="pl-10"
                {...register("email")}
              />
            </div>
            {errors.email && (
              <p
                id="owner-reset-email-error"
                className="mt-1 text-xs text-destructive"
              >
                {errors.email.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 w-full font-semibold"
          >
            <span>{isSubmitting ? "Submitting..." : "Submit Request"}</span>
            {!isSubmitting && <ArrowRight className="size-4" />}
          </Button>

          <div className="pt-2 text-center">
            <Link
              href="/login?role=BUSINESS_ADMIN"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back to Login</span>
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}
