"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AuthApiError,
  registerBusinessAccount,
} from "@/components/auth/auth-api";
import { StepBusinessLicense } from "@/components/auth/StepBusinessLicense";
import { StepOwnerInfo } from "@/components/auth/StepOwnerInfo";
import { StepReviewSubmit } from "@/components/auth/StepReviewSubmit";
import { getErrorMessage } from "@/lib/errors";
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
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [formData, setFormData] =
    useState<BusinessRegistrationData>(INITIAL_DATA);
  const [submitError, setSubmitError] = useState<string | null>(null);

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
    setSubmitError(null);
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmitApplication(values: ReviewAttestationValues) {
    setSubmitError(null);
    const updated = { ...formData, ...values };
    setFormData(updated);

    try {
      await registerBusinessAccount(updated);
      router.push("/pending-approval");
      router.refresh();
    } catch (error) {
      setSubmitError(
        error instanceof AuthApiError
          ? error.message
          : getErrorMessage(error),
      );
    }
  }

  if (step === 3) {
    return (
      <StepReviewSubmit
        data={formData}
        submitError={submitError}
        onEditStep={(targetStep) => {
          setSubmitError(null);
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
    </div>
  );
}
