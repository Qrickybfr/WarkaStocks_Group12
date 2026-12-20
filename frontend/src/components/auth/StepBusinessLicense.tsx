"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  FileText,
  Globe,
  MapPin,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { BusinessRegistrationStepper } from "@/components/auth/BusinessRegistrationStepper";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  businessLicenseSchema,
  type BusinessLicenseValues,
} from "@/lib/validations/auth";
import type { TradeLicenseFileMeta } from "@/types/platform";
import { cn } from "@/lib/utils";

const COUNTRIES = [
  "United States",
  "Ethiopia",
  "United Kingdom",
  "United Arab Emirates",
  "Kenya",
] as const;

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StepBusinessLicense({
  defaultValues,
  initialFile,
  onBack,
  onNext,
}: {
  defaultValues: BusinessLicenseValues;
  initialFile: TradeLicenseFileMeta | null;
  onBack: (values: BusinessLicenseValues, file: TradeLicenseFileMeta | null) => void;
  onNext: (values: BusinessLicenseValues, file: TradeLicenseFileMeta | null) => void;
}) {
  const [selectedFile, setSelectedFile] = useState<TradeLicenseFileMeta | null>(
    initialFile,
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const {
    control,
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<BusinessLicenseValues>({
    resolver: zodResolver(businessLicenseSchema),
    defaultValues,
  });

  function handleFileSelected(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_FILE_SIZE_BYTES) {
      setFileError("File size must be 10MB or smaller.");
      return;
    }
    const allowed = [
      "application/pdf",
      "image/png",
      "image/jpeg",
      "image/jpg",
    ];
    if (file.type && !allowed.includes(file.type)) {
      setFileError("Please upload a PDF, JPG, or PNG file.");
      return;
    }
    setFileError(null);
    setSelectedFile({
      name: file.name,
      size: file.size,
      type: file.type || "application/pdf",
    });
  }

  return (
    <div className="mx-auto w-full max-w-[760px]">
      <BusinessRegistrationStepper currentStep={2} variant="bar" />

      <div className="mt-7 text-center">
        <h1 className="font-serif text-3xl font-bold tracking-tight text-[#0d3b29]">
          Business &amp; Trade License Details
        </h1>
        <p className="mt-1.5 text-sm text-[#667085]">
          Enter your exact verified legal company information to verify your
          trade license.
        </p>
      </div>

      <form
        onSubmit={handleSubmit((values) => onNext(values, selectedFile))}
        noValidate
        className="mt-7 space-y-5"
      >
        <section className="rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-[0_8px_30px_rgba(16,35,26,0.04)] sm:p-8">
          <div className="flex items-start gap-3 border-b border-[#f2f4f7] pb-5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <Building2 className="size-5" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#101828]">
                1. Legal Company Information
              </h2>
              <p className="mt-0.5 text-xs text-[#667085]">
                Registered business profile for your enterprise workspace.
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div>
              <Label htmlFor="legalCompanyName">
                Legal Company Name <span className="text-destructive">*</span>
              </Label>
              <div className="relative mt-1.5">
                <Input
                  id="legalCompanyName"
                  type="text"
                  placeholder="Apex Logistics & Distribution Global LLC"
                  aria-invalid={!!errors.legalCompanyName}
                  className="bg-[#f3f4f8] pr-10"
                  {...register("legalCompanyName")}
                />
                <CheckCircle2
                  className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-primary"
                  aria-hidden="true"
                />
              </div>
              {errors.legalCompanyName && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.legalCompanyName.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="companyWebsite">Company Website (Optional)</Label>
              <div className="relative mt-1.5">
                <Globe
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                  aria-hidden="true"
                />
                <Input
                  id="companyWebsite"
                  type="url"
                  placeholder="https://apexlogisticsglobal.io"
                  aria-invalid={!!errors.companyWebsite}
                  className="bg-[#f3f4f8] pl-10"
                  {...register("companyWebsite")}
                />
              </div>
              {errors.companyWebsite && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.companyWebsite.message}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="registeredAddress">
                Registered Business Address{" "}
                <span className="text-destructive">*</span>
              </Label>
              <div className="relative mt-1.5">
                <MapPin
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
                  aria-hidden="true"
                />
                <Input
                  id="registeredAddress"
                  type="text"
                  placeholder="4800 Logistics Parkway, Suite 100"
                  aria-invalid={!!errors.registeredAddress}
                  className="bg-[#f3f4f8] pl-10"
                  {...register("registeredAddress")}
                />
              </div>
              {errors.registeredAddress && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.registeredAddress.message}
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="city">
                  City <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="city"
                  type="text"
                  placeholder="Atlanta"
                  aria-invalid={!!errors.city}
                  className="mt-1.5 bg-[#f3f4f8]"
                  {...register("city")}
                />
                {errors.city && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.city.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="postalCode">
                  Postal Code <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="postalCode"
                  type="text"
                  placeholder="30303"
                  aria-invalid={!!errors.postalCode}
                  className="mt-1.5 bg-[#f3f4f8]"
                  {...register("postalCode")}
                />
                {errors.postalCode && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.postalCode.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="country">
                  Country <span className="text-destructive">*</span>
                </Label>
                <div className="relative mt-1.5">
                  <select
                    id="country"
                    aria-invalid={!!errors.country}
                    className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-[#f3f4f8] pl-3.5 pr-9 text-sm text-foreground outline-none transition-colors focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20"
                    {...register("country")}
                  >
                    {COUNTRIES.map((country) => (
                      <option key={country} value={country}>
                        {country}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]"
                    aria-hidden="true"
                  />
                </div>
                {errors.country && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.country.message}
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-[0_8px_30px_rgba(16,35,26,0.04)] sm:p-8">
          <div className="flex items-start gap-3 border-b border-[#f2f4f7] pb-5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
              <ShieldCheck className="size-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#101828]">
                  2. Trade License &amp; Verification
                </h2>
                <span className="rounded-full bg-[#f2f4f7] px-2.5 py-0.5 text-[11px] font-medium text-[#667085]">
                  Optional
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#667085]">
                Provide active registration credentials if available, or upload
                later from your account settings.
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="tradeLicenseNumber">
                  Trade License / Registration Number (Optional)
                </Label>
                <Input
                  id="tradeLicenseNumber"
                  type="text"
                  placeholder="e.g. TL-94827-US"
                  className="mt-1.5 bg-[#f3f4f8]"
                  {...register("tradeLicenseNumber")}
                />
              </div>

              <div>
                <Label htmlFor="tradeLicenseExpiry">
                  Expiry Date (Optional)
                </Label>
                <Controller
                  control={control}
                  name="tradeLicenseExpiry"
                  render={({ field }) => (
                    <DatePicker
                      id="tradeLicenseExpiry"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      placeholder="Select expiry date"
                      className="mt-1.5"
                    />
                  )}
                />
              </div>
            </div>

            <div>
              <Label>Trade License Document (Optional)</Label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg"
                className="sr-only"
                onChange={(e) => handleFileSelected(e.target.files?.[0])}
              />

              {selectedFile ? (
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-secondary/40 px-4 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <FileText className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#101828]">
                        {selectedFile.name}
                      </p>
                      <p className="text-xs text-[#667085]">
                        {formatBytes(selectedFile.size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Replace
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove uploaded file"
                      onClick={() => {
                        setSelectedFile(null);
                        if (fileInputRef.current) {
                          fileInputRef.current.value = "";
                        }
                      }}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDragging(false);
                    handleFileSelected(e.dataTransfer.files?.[0]);
                  }}
                  className={cn(
                    "mt-1.5 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#d0d5dd] bg-[#f9fafb] px-4 py-7 text-center transition-colors hover:border-primary/50 hover:bg-secondary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                    isDragging && "border-primary bg-secondary/40",
                  )}
                >
                  <div className="flex size-10 items-center justify-center rounded-full bg-secondary text-primary">
                    <UploadCloud className="size-5" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-[#101828]">
                    Click to upload or drag &amp; drop
                  </p>
                  <p className="mt-1 text-xs text-[#667085]">
                    PDF, JPG, or PNG up to 10MB
                  </p>
                </div>
              )}

              {fileError && (
                <p className="mt-1.5 text-xs text-destructive">{fileError}</p>
              )}
            </div>
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="outline"
            onClick={() => onBack(getValues(), selectedFile)}
            className="w-full px-5 sm:w-auto"
          >
            <ArrowLeft className="size-4" />
            <span>Back to Owner Info</span>
          </Button>

          <Button type="submit" className="w-full px-6 font-semibold sm:w-auto">
            <span>Continue to Review</span>
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </form>
    </div>
  );
}
