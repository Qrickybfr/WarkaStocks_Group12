"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  IdCard,
  Lock,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { BusinessRegistrationStepper } from "@/components/auth/BusinessRegistrationStepper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  ownerInfoSchema,
  type OwnerInfoValues,
} from "@/lib/validations/auth";
import { cn } from "@/lib/utils";

const COUNTRY_CODES = [
  { value: "+1", label: "+1" },
  { value: "+251", label: "+251" },
  { value: "+44", label: "+44" },
  { value: "+971", label: "+971" },
  { value: "+254", label: "+254" },
] as const;

const CORPORATE_ROLES = [
  "Managing Director / Founder",
  "Chief Operating Officer",
  "General Manager",
  "Head of Supply Chain",
  "Authorized Representative",
] as const;

export function StepOwnerInfo({
  defaultValues,
  onNext,
}: {
  defaultValues: OwnerInfoValues;
  onNext: (values: OwnerInfoValues) => void;
}) {
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<OwnerInfoValues>({
    resolver: zodResolver(ownerInfoSchema),
    defaultValues,
  });

  return (
    <div className="mx-auto w-full max-w-[680px]">
      <BusinessRegistrationStepper currentStep={1} variant="minimal" />

      <div className="mt-7 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary">
          <span className="size-1.5 rounded-full bg-primary" />
          Business Registration
        </span>
        <h1 className="mt-3 font-serif text-3xl font-bold tracking-tight text-[#0d3b29]">
          Owner Information
        </h1>
        <p className="mt-1.5 text-sm text-[#667085]">
          Enter primary stakeholder details to initialize your Warka Inventory
          workspace.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onNext)}
        noValidate
        className="mt-7 rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-[0_8px_30px_rgba(16,35,26,0.05)] sm:p-8"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#f2f4f7] pb-5">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <Building2 className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#101828]">
                1. Primary Stakeholder &amp; Contact
              </h2>
              <p className="mt-0.5 text-xs text-[#667085]">
                Legal representative authorized to administer this organization.
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-[#667085]">
            All fields required
          </span>
        </div>

        <div className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="firstName">
                First Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="firstName"
                type="text"
                autoComplete="given-name"
                placeholder="Elena"
                aria-invalid={!!errors.firstName}
                className="mt-1.5 bg-card"
                {...register("firstName")}
              />
              {errors.firstName && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.firstName.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="lastName">
                Last Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="lastName"
                type="text"
                autoComplete="family-name"
                placeholder="Rostova"
                aria-invalid={!!errors.lastName}
                className="mt-1.5 bg-card"
                {...register("lastName")}
              />
              {errors.lastName && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.lastName.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="workEmail">
                Work Email <span className="text-destructive">*</span>
              </Label>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
                <CheckCircle2 className="size-3.5" />
                Verified Corporate Domain
              </span>
            </div>
            <div className="relative mt-1.5">
              <Mail
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="workEmail"
                type="email"
                autoComplete="email"
                placeholder="e.rostova@warkaenterprise.com"
                aria-invalid={!!errors.workEmail}
                className="bg-card pl-10 pr-10"
                {...register("workEmail")}
              />
              <CheckCircle2
                className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-primary"
                aria-hidden="true"
              />
            </div>
            {errors.workEmail && (
              <p className="mt-1 text-xs text-destructive">
                {errors.workEmail.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="phoneNumber">
                Phone Number <span className="text-destructive">*</span>
              </Label>
              <div className="mt-1.5 flex gap-2">
                <div className="w-24 shrink-0">
                  <Select
                    id="countryCode"
                    aria-label="Country dial code"
                    value={watch("countryCode")}
                    onValueChange={(value) =>
                      setValue("countryCode", value, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                    className="bg-card"
                  >
                    {COUNTRY_CODES.map((code) => (
                      <option key={code.value} value={code.value}>
                        {code.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <Input
                  id="phoneNumber"
                  type="tel"
                  autoComplete="tel-national"
                  placeholder="(555) 234-5678"
                  aria-invalid={!!errors.phoneNumber}
                  className="bg-card"
                  {...register("phoneNumber")}
                />
              </div>
              {errors.phoneNumber && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.phoneNumber.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="corporateRole">
                Corporate Role / Title{" "}
                <span className="text-destructive">*</span>
              </Label>
              <div className="mt-1.5">
                <Select
                  id="corporateRole"
                  aria-invalid={!!errors.corporateRole}
                  value={watch("corporateRole")}
                  onValueChange={(value) =>
                    setValue("corporateRole", value, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  className={cn(
                    "bg-card",
                    errors.corporateRole && "border-destructive",
                  )}
                >
                  {CORPORATE_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </Select>
              </div>
              {errors.corporateRole && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.corporateRole.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="password">
                Password <span className="text-destructive">*</span>
              </Label>
              <span id="password-policy-hint" className="text-[11px] text-[#667085]">
                Min 10 chars, uppercase, lowercase, number, and symbol
              </span>
            </div>
            <div className="relative mt-1.5">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="••••••••••••"
                aria-invalid={!!errors.password}
                aria-describedby={
                  errors.password
                    ? "password-policy-hint password-error"
                    : "password-policy-hint"
                }
                className="bg-card pl-10 pr-10"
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

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="nationalId">
                Government ID / National ID Number{" "}
                <span className="text-destructive">*</span>
              </Label>
              <span className="text-[11px] text-[#667085]">
                Required for KYC verification
              </span>
            </div>
            <div className="relative mt-1.5">
              <IdCard
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
              <Input
                id="nationalId"
                type="text"
                placeholder="ID-10294-778B"
                aria-invalid={!!errors.nationalId}
                className="bg-card pl-10 pr-10"
                {...register("nationalId")}
              />
              <Lock
                className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                aria-hidden="true"
              />
            </div>
            {errors.nationalId && (
              <p className="mt-1 text-xs text-destructive">
                {errors.nationalId.message}
              </p>
            )}
          </div>
        </div>

        <div className="mt-7 flex flex-col-reverse gap-3 border-t border-[#f2f4f7] pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/login?role=BUSINESS_ADMIN"
            className="inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-[#475467] hover:text-foreground sm:justify-start sm:py-0"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to Sign in</span>
          </Link>

          <Button type="submit" className="w-full px-5 font-semibold sm:w-auto">
            <span>Continue to Business &amp; License</span>
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}
