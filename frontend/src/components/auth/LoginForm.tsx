"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { WarkaLogoMark } from "@/components/auth/AuthIcons";
import {
  AuthApiError,
  fetchCurrentSession,
  loginWithCredentials,
  logoutSession,
} from "@/components/auth/auth-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { ROLE_HOME, ROLE_LABEL, isRole } from "@/lib/permissions";
import { loginSchema, type LoginFormValues } from "@/lib/validations/auth";
import { cn } from "@/lib/utils";

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const searchParams = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);

  const rawSelectedRole = searchParams.get("role");
  const selectedRole = isRole(rawSelectedRole) ? rawSelectedRole : null;

  const initialBanner = (() => {
    const statusParam = searchParams.get("status");
    const reasonParam = searchParams.get("reason");
    if (statusParam === "pending") {
      return {
        tone: "warning" as const,
        message:
          "Your business registration is pending Super Admin approval. Dashboard access is locked until approved.",
      };
    }
    if (statusParam === "suspended") {
      return {
        tone: "danger" as const,
        message:
          "Your business account is currently suspended. Contact your administrator to reactivate it.",
      };
    }
    if (reasonParam === "session") {
      return {
        tone: "warning" as const,
        message:
          "Your session expired or approval status needs verification. Please sign in again.",
      };
    }
    if (reasonParam === "password_changed") {
      return {
        tone: "success" as const,
        message:
          "Your password has been updated. Sign in with your new password to access your dashboard.",
      };
    }
    return null;
  })();

  const [statusNotice, setStatusNotice] = useState<{
    tone: "info" | "warning" | "danger" | "success";
    message: string;
  } | null>(initialBanner);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      rememberDevice: true,
    },
  });

  async function onSubmit(values: LoginFormValues) {
    setStatusNotice(null);
    const email = values.email.trim().toLowerCase();

    try {
      await loginWithCredentials({
        email,
        password: values.password,
        rememberDevice: values.rememberDevice,
        role: selectedRole,
      });
      queryClient.clear();

      const session = await fetchCurrentSession();
      if (!session) {
        setStatusNotice({
          tone: "danger",
          message: getErrorMessage({ error: { code: "UNAUTHENTICATED" } }),
        });
        return;
      }

      if (selectedRole && session.role !== selectedRole) {
        await logoutSession();
        setStatusNotice({
          tone: "danger",
          message: `Role mismatch: this account is registered as ${ROLE_LABEL[session.role]}, not ${ROLE_LABEL[selectedRole]}. Please select the correct role to sign in.`,
        });
        return;
      }

      if (session.mustChangePassword) {
        router.push("/change-password");
        router.refresh();
        return;
      }

      if (session.role === "SUPER_ADMIN") {
        router.push(ROLE_HOME.SUPER_ADMIN);
        router.refresh();
        return;
      }

      const businessStatus = session.business?.status;
      if (businessStatus === "ACTIVE") {
        router.push(ROLE_HOME[session.role]);
        router.refresh();
        return;
      }

      if (businessStatus === "PENDING") {
        router.push("/pending-approval");
        router.refresh();
        return;
      }

      if (businessStatus === "SUSPENDED") {
        router.push("/pending-approval?status=suspended");
        router.refresh();
        return;
      }

      setStatusNotice({
        tone: "danger",
        message: getErrorMessage({ error: { code: "SESSION_EXPIRED" } }),
      });
    } catch (error) {
      if (
        error instanceof AuthApiError &&
        error.code === "BUSINESS_NOT_ACTIVE"
      ) {
        router.push("/pending-approval?status=suspended");
        router.refresh();
        return;
      }

      setStatusNotice({
        tone: "danger",
        message:
          error instanceof AuthApiError
            ? error.message
            : getErrorMessage(error),
      });
    }
  }

  return (
    <div className="w-full rounded-2xl border border-[#eaecf0] bg-card px-5 py-7 shadow-[0_8px_30px_rgba(16,35,26,0.06)] sm:px-9 sm:py-10">
      <div className="flex flex-col items-center text-center">
        <WarkaLogoMark />
        <h1 className="mt-4 font-serif text-[26px] font-bold tracking-tight text-[#0d3b29]">
          Warka Stocks
        </h1>
        <p className="mt-1 text-[13px] text-[#667085]">
          Sign in to your account
        </p>

        {selectedRole && (
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-muted/80 px-3 py-1 text-xs font-medium text-foreground">
            <User className="size-3.5 text-primary" aria-hidden="true" />
            <span>{ROLE_LABEL[selectedRole]}</span>
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="mt-6 space-y-4"
      >
        {statusNotice && (
          <div
            role="status"
            className={cn(
              "rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed",
              statusNotice.tone === "warning" &&
                "border-warning/25 bg-warning-soft text-warning",
              statusNotice.tone === "danger" &&
                "border-danger/25 bg-danger-soft text-danger",
              statusNotice.tone === "success" &&
                "border-success/25 bg-success-soft text-success",
              statusNotice.tone === "info" &&
                "border-primary/20 bg-secondary/70 text-secondary-foreground",
            )}
          >
            {statusNotice.message}
          </div>
        )}

        <div>
          <Label htmlFor="email">Email Address</Label>
          <div className="relative mt-1.5">
            <Mail
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
              aria-hidden="true"
            />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "email-error" : undefined}
              className="pl-10"
              {...register("email")}
            />
          </div>
          {errors.email && (
            <p id="email-error" className="mt-1 text-xs text-destructive">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="password">Password</Label>
            {selectedRole === "STOREKEEPER" || selectedRole === "SALES_REP" ? (
              <button
                type="button"
                onClick={() =>
                  setStatusNotice({
                    tone: "info",
                    message:
                      "Staff members should ask their Business Owner to reset their password from Settings → Staff & Access.",
                  })
                }
                className="cursor-pointer text-xs font-semibold text-primary hover:underline"
              >
                Forgot password?
              </button>
            ) : (
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
              aria-hidden="true"
            />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="•••••••••••••"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? "password-error" : undefined}
              className="pl-10 pr-10"
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-2.5 top-1/2 flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-[#667085] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p id="password-error" className="mt-1 text-xs text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="pt-0.5">
          <label className="inline-flex cursor-pointer items-center gap-2.5 select-none">
            <input
              type="checkbox"
              className="peer sr-only"
              {...register("rememberDevice")}
            />
            <span
              aria-hidden="true"
              className="flex size-4 items-center justify-center rounded border border-[#d0d5dd] bg-card text-transparent transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring/40"
            >
              <Check className="size-3 stroke-[3]" />
            </span>
            <span className="text-[13px] text-[#475467]">Remember me</span>
          </label>
        </div>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="mt-1 w-full font-semibold"
        >
          <span>Sign In</span>
          <ArrowRight className="size-4" />
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-[#667085]">
        Don&apos;t have an account?{" "}
        <Link
          href="/register-business"
          className="font-semibold text-primary underline underline-offset-2 hover:text-primary/80"
        >
          Register
        </Link>
      </p>

      <p className="mt-5 text-center text-[11px] text-[#98a2b3]">
        &copy; 2026 Warka Stocks. All rights reserved.
      </p>
    </div>
  );
}
