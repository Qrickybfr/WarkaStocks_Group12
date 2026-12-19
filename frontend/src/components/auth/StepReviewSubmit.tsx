"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Rocket,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useForm } from "react-hook-form";

import { WarkaBoxMark } from "@/components/auth/AuthIcons";
import { BusinessRegistrationStepper } from "@/components/auth/BusinessRegistrationStepper";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  reviewAttestationSchema,
  type ReviewAttestationValues,
} from "@/lib/validations/auth";
import type { BusinessRegistrationData } from "@/types/platform";

import TermsModal from "./TermsModal";

function maskId(id: string) {
  const trimmed = id.trim();
  if (trimmed.length <= 4) return "••••";
  return `••••-••••-${trimmed.slice(-4)}`;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StepReviewSubmit({
  data,
  submitError,
  onEditStep,
  onBack,
  onSubmitApplication,
}: {
  data: BusinessRegistrationData;
  submitError?: string | null;
  onEditStep: (step: 1 | 2) => void;
  onBack: (values: ReviewAttestationValues) => void;
  onSubmitApplication: (values: ReviewAttestationValues) => void | Promise<void>;
}) {
  const [helpNotice, setHelpNotice] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ReviewAttestationValues>({
    resolver: zodResolver(reviewAttestationSchema),
    defaultValues: {
      certifyAccuracy: data.certifyAccuracy,
      agreePolicies: data.agreePolicies,
      digitalSignature: data.digitalSignature,
    },
  });

  const fullName = `${data.firstName} ${data.lastName}`.trim();

  const initials =
    `${data.firstName[0] ?? ""}${data.lastName[0] ?? ""}`.toUpperCase() ||
    "WS";

  return (
    <div className="flex min-h-screen w-full flex-col">
      <header className="w-full border-b border-[#eaecf0] bg-card px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <WarkaBoxMark />
            <span className="font-serif text-lg font-bold tracking-tight text-[#0d3b29]">
              Warka Inventory
            </span>
          </div>

          <span className="hidden items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary sm:inline-flex">
            <span className="size-1.5 rounded-full bg-primary" />
            Tenant Registration
          </span>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setHelpNotice((prev) => !prev)}
              className="cursor-pointer text-xs font-medium text-[#475467] hover:text-foreground"
            >
              Help &amp; Docs
            </button>

            <div
              className="flex size-8 items-center justify-center rounded-full bg-[#10231a] text-xs font-semibold text-white"
              title={fullName || "Applicant"}
            >
              {initials}
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[780px] flex-1 px-4 py-8 sm:px-6">
        {helpNotice && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-primary/20 bg-secondary/70 px-4 py-3 text-xs text-secondary-foreground"
          >
            Need help with registration? Review all sections below or use the{" "}
            <strong>Edit</strong> links on any card to update your details
            before submitting for Super Admin review.
          </div>
        )}

        <BusinessRegistrationStepper currentStep={3} variant="compact" />

        <div className="mt-6">
          <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0d3b29]">
            Review Your Application
          </h1>

          <p className="mt-1 text-sm text-[#667085]">
            Please verify your enterprise details and authorization declarations
            before workspace activation.
          </p>
        </div>

        <form
          onSubmit={handleSubmit(onSubmitApplication)}
          noValidate
          className="mt-6 space-y-5"
        >
          {/* Card 1: Owner & Stakeholder Profile */}
          <section className="rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-[0_6px_24px_rgba(16,35,26,0.04)]">
            <div className="flex items-center justify-between gap-3 border-b border-[#f2f4f7] pb-4">
              <div className="flex items-center gap-2.5">
                <UserCheck className="size-4 text-primary" />

                <h2 className="text-sm font-semibold text-[#101828]">
                  Owner &amp; Stakeholder Profile
                </h2>
              </div>

              <button
                type="button"
                onClick={() => onEditStep(1)}
                className="cursor-pointer text-xs font-semibold text-primary hover:underline"
              >
                Edit
              </button>
            </div>

            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Legal Representative
                </dt>

                <dd className="mt-1 font-semibold text-[#101828]">
                  {fullName}
                </dd>

                <dd className="text-xs text-[#667085]">
                  {data.corporateRole}
                </dd>
              </div>

              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Identity Verification
                </dt>

                <dd className="mt-1 flex flex-wrap items-center gap-2 font-medium text-[#101828]">
                  <span>National ID: {maskId(data.nationalId)}</span>

                  <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-medium text-success">
                    <CheckCircle2 className="size-3" />
                    Provided
                  </span>
                </dd>

                <dd className="text-xs text-[#667085]">
                  KYC details sealed for review
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Contact &amp; Workspace
                </dt>

                <dd className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#344054]">
                  <span>{data.workEmail}</span>

                  <span aria-hidden="true" className="text-[#d0d5dd]">
                    &bull;
                  </span>

                  <span>
                    {data.countryCode} {data.phoneNumber}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          {/* Card 2: Business & Trade License */}
          <section className="rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-[0_6px_24px_rgba(16,35,26,0.04)]">
            <div className="flex items-center justify-between gap-3 border-b border-[#f2f4f7] pb-4">
              <div className="flex items-center gap-2.5">
                <Building2 className="size-4 text-primary" />

                <h2 className="text-sm font-semibold text-[#101828]">
                  Business &amp; Trade License
                </h2>
              </div>

              <button
                type="button"
                onClick={() => onEditStep(2)}
                className="cursor-pointer text-xs font-semibold text-primary hover:underline"
              >
                Edit
              </button>
            </div>

            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Legal Entity Name
                </dt>

                <dd className="mt-1 font-semibold text-[#101828]">
                  {data.legalCompanyName}
                </dd>
              </div>

              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Trade License / Registration
                </dt>

                <dd className="mt-1 font-medium text-[#101828]">
                  {data.tradeLicenseNumber || "Not provided (optional)"}
                </dd>
              </div>

              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Registered Address
                </dt>

                <dd className="mt-1 text-xs leading-relaxed text-[#344054]">
                  {data.registeredAddress}
                  <br />
                  {data.city}, {data.postalCode} &bull; {data.country}
                </dd>
              </div>

              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Website &amp; License Expiry
                </dt>

                <dd className="mt-1 text-xs leading-relaxed text-[#344054]">
                  {data.companyWebsite ? (
                    <span className="block font-medium text-primary">
                      {data.companyWebsite}
                    </span>
                  ) : (
                    <span className="block text-[#667085]">
                      No website provided
                    </span>
                  )}

                  <span className="text-[#667085]">
                    Expiry: {data.tradeLicenseExpiry || "Not specified"}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="mt-5 border-t border-[#f2f4f7] pt-4">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                Uploaded Documentation
              </p>

              {data.tradeLicenseFile ? (
                <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-[#eaecf0] bg-[#f8f9fc] px-3.5 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileText className="size-4 shrink-0 text-primary" />

                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#101828]">
                        {data.tradeLicenseFile.name}
                      </p>

                      <p className="text-[11px] text-[#667085]">
                        {formatBytes(data.tradeLicenseFile.size)}
                      </p>
                    </div>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-medium text-success">
                    <CheckCircle2 className="size-3" />
                    Attached
                  </span>
                </div>
              ) : (
                <p className="mt-1.5 text-xs text-[#667085]">
                  No trade license document uploaded (optional — you can upload
                  it later from Business Settings).
                </p>
              )}
            </div>
          </section>

          {/* Card 3: Attestation & Authorization */}
          <section className="rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-[0_6px_24px_rgba(16,35,26,0.04)]">
            <div className="flex items-center gap-2.5 border-b border-[#f2f4f7] pb-4">
              <ShieldCheck className="size-4 text-primary" />

              <h2 className="text-sm font-semibold text-[#101828]">
                Attestation &amp; Authorization
              </h2>
            </div>

            <div className="mt-4 space-y-3.5">
              {/* Accuracy declaration */}
              <div>
                <label className="flex cursor-pointer items-start gap-2.5 select-none">
                  <input
                    type="checkbox"
                    className="peer sr-only"
                    {...register("certifyAccuracy")}
                  />

                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border border-[#d0d5dd] bg-card text-transparent transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring/40"
                  >
                    <Check className="size-3 stroke-[3]" />
                  </span>

                  <span className="text-xs leading-relaxed text-[#344054]">
                    I, <strong>{fullName}</strong>, certify that all corporate
                    information submitted is authentic, accurate, and fully
                    authorized on behalf of{" "}
                    <strong>{data.legalCompanyName}</strong>.
                  </span>
                </label>

                {errors.certifyAccuracy && (
                  <p className="mt-1 pl-6.5 text-xs text-destructive">
                    {errors.certifyAccuracy.message}
                  </p>
                )}
              </div>

              {/* Terms agreement */}
              <div>
                <div className="flex items-start gap-2.5">
                  <input
                    id="agreePolicies"
                    type="checkbox"
                    className="peer sr-only"
                    {...register("agreePolicies")}
                  />

                  <label
                    htmlFor="agreePolicies"
                    className="mt-0.5 flex size-4 shrink-0 cursor-pointer items-center justify-center rounded border border-[#d0d5dd] bg-card text-transparent transition-colors peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring/40"
                  >
                    <Check className="size-3 stroke-[3]" />
                  </label>

                  <span className="text-xs leading-relaxed text-[#344054]">
                    I agree to the{" "}
                    <button
                      type="button"
                      onClick={() => setTermsOpen(true)}
                      className="cursor-pointer font-semibold text-primary underline hover:opacity-80"
                    >
                      Warka Terms of Service, and Acceptable Use Policy.
                    </button>

                  </span>
                </div>

                {errors.agreePolicies && (
                  <p className="mt-1 pl-6.5 text-xs text-destructive">
                    {errors.agreePolicies.message}
                  </p>
                )}
              </div>

              {/* Digital signature */}
              <div className="pt-2">
                <Label
                  htmlFor="digitalSignature"
                  className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]"
                >
                  Digital Signature (Type Full Name)
                </Label>

                <Input
                  id="digitalSignature"
                  type="text"
                  placeholder={fullName || "Elena Rostova"}
                  aria-invalid={!!errors.digitalSignature}
                  className="mt-1.5 bg-[#f3f4f8] font-serif italic"
                  {...register("digitalSignature")}
                />

                {errors.digitalSignature && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.digitalSignature.message}
                  </p>
                )}
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
              >
                {submitError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-3 border-t border-[#f2f4f7] pt-5 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="outline"
                onClick={() => onBack(getValues())}
                className="w-full bg-[#f3f4f8] px-4 text-[#344054] sm:w-auto"
              >
                Back to Business &amp; License
              </Button>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="w-full px-5 font-semibold sm:w-auto"
              >
                <Rocket className="size-4 shrink-0" />
                <span>Submit Application &amp; Provision Workspace</span>
              </Button>
            </div>

            <p className="mt-4 text-center text-[11px] text-[#98a2b3]">
              Applications are typically reviewed by an administrator within
              2&ndash;4 business hours.
            </p>
          </section>
        </form>
      </div>

      {/* Terms popup */}
      <TermsModal
        isOpen={termsOpen}
        onClose={() => setTermsOpen(false)}
      />
    </div>
  );
}