"use client";

import { useState } from "react";
import { RegistrationSubmittedCard } from "@/components/auth/RegistrationSubmittedCard";
import { StepBusinessLicense } from "@/components/auth/StepBusinessLicense";
import { StepOwnerInfo } from "@/components/auth/StepOwnerInfo";
import { StepReviewSubmit } from "@/components/auth/StepReviewSubmit";
import { addBusinessApplication } from "@/lib/business-applications-store";
import { setRoleCookie } from "@/lib/role-cookie";
import type {
  BusinessLicenseValues,
  OwnerInfoValues,
  ReviewAttestationValues,
} from "@/lib/validations/auth";
import type {
  BusinessRegistrationData,
  TradeLicenseFileMeta,
} from "@/types/platform";

const INITIAL_DATA: BusinessRegistrationData = {
  firstName: "",
  lastName: "",
  workEmail: "",
  countryCode: "+1",
  phoneNumber: "",
  password: "",
  corporateRole: "Managing Director / Founder",
  nationalId: "",
  legalCompanyName: "",
  companyWebsite: "",
  registeredAddress: "",
  city: "",
  postalCode: "",
  country: "United States",
  tradeLicenseNumber: "",
  tradeLicenseExpiry: "",
  tradeLicenseFile: null,
  certifyAccuracy: false,
  agreePolicies: false,
  digitalSignature: "",
};

export function BusinessRegistrationWizard() {
  const [step, setStep] = useState<1 | 2 | 3 | "submitted">(1);
  const [formData, setFormData] =
    useState<BusinessRegistrationData>(INITIAL_DATA);
  const [referenceId, setReferenceId] = useState("APP-2025-1042");

  function handleOwnerNext(values: OwnerInfoValues) {
    setFormData((prev) => ({ ...prev, ...values }));
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleBusinessBack(
    values: BusinessLicenseValues,
    file: TradeLicenseFileMeta | null,
  ) {
    setFormData((prev) => ({ ...prev, ...values, tradeLicenseFile: file }));
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleBusinessNext(
    values: BusinessLicenseValues,
    file: TradeLicenseFileMeta | null,
  ) {
    setFormData((prev) => ({ ...prev, ...values, tradeLicenseFile: file }));
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleReviewBack(values: ReviewAttestationValues) {
    setFormData((prev) => ({ ...prev, ...values }));
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleSubmitApplication(values: ReviewAttestationValues) {
    const updated = { ...formData, ...values };
    const code = `APP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    setFormData(updated);
    setRoleCookie("BUSINESS_ADMIN", "PENDING");
    addBusinessApplication(updated, code);
    try {
      localStorage.setItem(
        "warka_pending_registration",
        JSON.stringify({
          email: updated.workEmail.toLowerCase(),
          companyName: updated.legalCompanyName,
          status: "PENDING",
        }),
      );
    } catch {
      // ignore storage errors in restricted contexts
    }
    setReferenceId(code);
    setStep("submitted");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleReset() {
    setFormData(INITIAL_DATA);
    setStep(1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (step === 3) {
    return (
      <StepReviewSubmit
        data={formData}
        onEditStep={(targetStep) => {
          setStep(targetStep);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onBack={handleReviewBack}
        onSubmitApplication={handleSubmitApplication}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 sm:py-10">
      {step === 1 && (
        <StepOwnerInfo
          defaultValues={{
            firstName: formData.firstName,
            lastName: formData.lastName,
            workEmail: formData.workEmail,
            countryCode: formData.countryCode,
            phoneNumber: formData.phoneNumber,
            password: formData.password,
            corporateRole: formData.corporateRole,
            nationalId: formData.nationalId,
          }}
          onNext={handleOwnerNext}
        />
      )}

      {step === 2 && (
        <StepBusinessLicense
          defaultValues={{
            legalCompanyName: formData.legalCompanyName,
            companyWebsite: formData.companyWebsite ?? "",
            registeredAddress: formData.registeredAddress,
            city: formData.city,
            postalCode: formData.postalCode,
            country: formData.country,
            tradeLicenseNumber: formData.tradeLicenseNumber ?? "",
            tradeLicenseExpiry: formData.tradeLicenseExpiry ?? "",
          }}
          initialFile={formData.tradeLicenseFile ?? null}
          onBack={handleBusinessBack}
          onNext={handleBusinessNext}
        />
      )}

      {step === "submitted" && (
        <RegistrationSubmittedCard
          data={formData}
          referenceId={referenceId}
          onStartNew={handleReset}
        />
      )}
    </div>
  );
}
