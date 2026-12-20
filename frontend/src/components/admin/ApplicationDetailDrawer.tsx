"use client";

import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  FileText,
  X,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  isPendingStatus,
  type BusinessApplicationRecord,
} from "@/lib/business-applications-store";
import { cn } from "@/lib/utils";

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ApplicationDetailDrawer({
  application,
  onClose,
  onApprove,
  onReject,
}: {
  application: BusinessApplicationRecord;
  onClose: () => void;
  onApprove: (application: BusinessApplicationRecord) => void;
  onReject: (application: BusinessApplicationRecord) => void;
}) {
  const [confirmAction, setConfirmAction] = useState<
    "approve" | "reject" | null
  >(null);
  const [showDocPreview, setShowDocPreview] = useState(false);

  const pending = isPendingStatus(application.status);
  const canApprove = pending || application.status === "REJECTED";
  const fullName = `${application.firstName} ${application.lastName}`.trim();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-company-title"
    >
      <button
        type="button"
        aria-label="Close application drawer backdrop"
        onClick={onClose}
        className="flex-1 cursor-default"
      />

      <aside className="flex h-full w-full max-w-[520px] flex-col border-l border-[#eaecf0] bg-card shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#eaecf0] px-6 py-5">
          <div>
            <h2
              id="drawer-company-title"
              className="text-lg font-bold tracking-tight text-[#101828]"
            >
              {application.legalCompanyName}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-medium text-[#667085]">
                {application.applicationCode}
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                  pending && "bg-warning-soft text-warning",
                  application.status === "APPROVED" &&
                    "bg-success-soft text-success",
                  application.status === "REJECTED" &&
                    "bg-danger-soft text-danger",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    pending && "bg-warning",
                    application.status === "APPROVED" && "bg-success",
                    application.status === "REJECTED" && "bg-danger",
                  )}
                />
                {pending
                  ? "Pending Verification"
                  : application.status === "APPROVED"
                    ? "Approved"
                    : "Rejected"}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close application details"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#667085] hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Section 1: Applicant Information */}
          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#101828]">
                Applicant Information
              </h3>
              <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[10px] font-semibold text-success">
                Authorized Signatory
              </span>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#eaecf0] bg-[#f8f9fc] p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Full Name
                </p>
                <p className="mt-1 text-xs font-bold text-[#101828]">
                  {fullName}
                </p>
                <p className="mt-0.5 text-[11px] text-[#667085]">
                  {application.corporateRole}
                </p>
              </div>

              <div className="rounded-xl border border-[#eaecf0] bg-[#f8f9fc] p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Phone Number
                </p>
                <p className="mt-1 text-xs font-bold text-[#101828]">
                  {application.countryCode} {application.phoneNumber}
                </p>
                <p className="mt-0.5 text-[11px] text-[#667085]">
                  National ID: {application.nationalId}
                </p>
              </div>

              <div className="rounded-xl border border-[#eaecf0] bg-[#f8f9fc] p-3.5 sm:col-span-2">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  Work Email
                </p>
                <p className="mt-1 text-xs font-semibold text-[#101828]">
                  {application.workEmail}
                </p>
              </div>
            </div>
          </section>

          {/* Section 2: Business Information */}
          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#101828]">
                Business Information
              </h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-success-soft px-2.5 py-0.5 text-[10px] font-semibold text-success">
                <CheckCircle2 className="size-3" />
                Submitted Details
              </span>
            </div>

            <dl className="mt-3 divide-y divide-[#f2f4f7] rounded-xl border border-[#eaecf0] bg-[#f8f9fc] px-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                <dt className="text-[#667085]">Registered Name</dt>
                <dd className="break-words text-right font-semibold text-[#101828]">
                  {application.legalCompanyName}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                <dt className="text-[#667085]">Trade License / Reg No.</dt>
                <dd className="flex items-center gap-1.5 break-all text-right font-semibold text-[#101828]">
                  <span>
                    {application.tradeLicenseNumber || "Not provided"}
                  </span>
                  {application.tradeLicenseNumber && (
                    <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                  )}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                <dt className="text-[#667085]">License Expiry</dt>
                <dd className="text-right font-medium text-[#344054]">
                  {application.tradeLicenseExpiry || "Not specified"}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                <dt className="text-[#667085]">Company Website</dt>
                <dd className="break-all text-right font-medium text-[#344054]">
                  {application.companyWebsite || "Not provided"}
                </dd>
              </div>
              <div className="py-3">
                <dt className="text-[#667085]">Registered Address</dt>
                <dd className="mt-1 font-medium text-[#101828]">
                  {application.registeredAddress}, {application.city},{" "}
                  {application.postalCode}, {application.country}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-3">
                <dt className="text-[#667085]">Digital Signature</dt>
                <dd className="font-serif italic font-semibold text-[#101828]">
                  {application.digitalSignature}
                </dd>
              </div>
            </dl>
          </section>

          {/* Section 3: Verification Documents */}
          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#101828]">
                Verification Documents
              </h3>
              <span className="text-[11px] font-medium text-[#667085]">
                {application.tradeLicenseFile
                  ? "1 Attached File"
                  : "No File Attached"}
              </span>
            </div>

            {application.tradeLicenseFile ? (
              <div className="mt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#eaecf0] bg-card px-4 py-3 shadow-2xs">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger">
                      <FileText className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#101828]">
                        {application.tradeLicenseFile.name}
                      </p>
                      <p className="text-[11px] text-[#667085]">
                        {formatBytes(application.tradeLicenseFile.size)} &bull;{" "}
                        Uploaded {application.submittedLabel}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDocPreview((prev) => !prev)}
                    aria-label="Preview document details"
                    className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#475467] hover:bg-muted"
                  >
                    <Eye className="size-4" />
                  </button>
                </div>

                {showDocPreview && (
                  <div className="rounded-xl border border-primary/20 bg-secondary/45 p-3.5 text-xs text-secondary-foreground">
                    <p className="font-semibold">
                      Document Metadata Preview (Mock)
                    </p>
                    <p className="mt-1 text-[11px]">
                      File: {application.tradeLicenseFile.name} (
                      {application.tradeLicenseFile.type}) &mdash;{" "}
                      {formatBytes(application.tradeLicenseFile.size)}. Real
                      file downloads will be served from backend object storage.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3 rounded-xl border border-dashed border-[#d0d5dd] bg-[#f8f9fc] px-4 py-4 text-xs text-[#667085]">
                No trade license document was uploaded (optional in Step 2).
              </div>
            )}
          </section>

          {confirmAction === "approve" && canApprove && (
            <div
              role="alertdialog"
              aria-labelledby="confirm-approve-title"
              className="rounded-xl border border-primary/25 bg-secondary/60 p-4"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <h4
                    id="confirm-approve-title"
                    className="text-xs font-bold text-[#0d3b29]"
                  >
                    Confirm Application Approval
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#475467]">
                    Approving{" "}
                    <strong>{application.legalCompanyName}</strong> activates
                    its workspace and moves it to the Businesses list as Active.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onApprove(application)}
                      className="h-8 bg-[#0d3b29] px-3 text-xs font-semibold text-white hover:bg-primary"
                    >
                      Confirm Approve
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmAction(null)}
                      className="h-8 bg-card px-3 text-xs"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {confirmAction === "reject" && pending && (
            <div
              role="alertdialog"
              aria-labelledby="confirm-reject-title"
              className="rounded-xl border border-danger/30 bg-danger-soft p-4"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
                <div>
                  <h4
                    id="confirm-reject-title"
                    className="text-xs font-bold text-danger"
                  >
                    Confirm Application Rejection
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[#475467]">
                    Are you sure you want to reject{" "}
                    <strong>{application.legalCompanyName}</strong>? It will be
                    removed from the pending queue.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => onReject(application)}
                      className="h-8 bg-destructive px-3 text-xs font-semibold text-white hover:bg-destructive/90"
                    >
                      Confirm Reject
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmAction(null)}
                      className="h-8 bg-card px-3 text-xs"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Fixed Drawer Footer */}
        <div className="border-t border-[#eaecf0] bg-card px-4 py-4 sm:px-6">
          {pending ? (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirmAction("reject")}
                className="min-h-10 w-full flex-1 border-danger/30 bg-danger-soft/60 text-xs font-semibold text-danger hover:bg-danger-soft"
              >
                <X className="size-3.5" />
                <span>Reject Application</span>
              </Button>
              <Button
                type="button"
                onClick={() => setConfirmAction("approve")}
                className="min-h-10 w-full flex-1 bg-[#0d3b29] text-xs font-semibold text-white hover:bg-primary"
              >
                <Check className="size-3.5" />
                <span>Approve Application</span>
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#667085]">
                Decision recorded:{" "}
                <strong className="text-[#101828]">{application.status}</strong>
              </span>
              <div className="flex items-center gap-2">
                {application.status === "REJECTED" && (
                  <Button
                    type="button"
                    onClick={() => setConfirmAction("approve")}
                    className="min-h-10 bg-[#0d3b29] text-xs font-semibold text-white hover:bg-primary"
                  >
                    <Check className="size-3.5" />
                    <span>Approve Application</span>
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={onClose}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
