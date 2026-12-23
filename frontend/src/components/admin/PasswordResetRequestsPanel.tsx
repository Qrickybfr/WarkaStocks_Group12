"use client";

import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  approveOwnerResetRequest,
  generateOwnerTempPasswordForRequest,
  getServerResetRequestsSnapshot,
  loadResetRequests,
  rejectOwnerResetRequest,
  subscribeMockAuthStore,
} from "@/lib/mock-auth-store";
import type {
  PasswordResetRequest,
  PasswordResetRequestStatus,
} from "@/types/platform";
import { cn } from "@/lib/utils";

type StatusFilter = "ALL" | PasswordResetRequestStatus;

const STATUS_STYLE: Record<
  PasswordResetRequestStatus,
  { label: string; badge: string; dot: string }
> = {
  PENDING: {
    label: "Pending",
    badge: "bg-warning-soft text-warning",
    dot: "bg-warning",
  },
  APPROVED: {
    label: "Approved",
    badge: "bg-info-soft text-info",
    dot: "bg-info",
  },
  REJECTED: {
    label: "Rejected",
    badge: "bg-danger-soft text-danger",
    dot: "bg-danger",
  },
  COMPLETED: {
    label: "Completed",
    badge: "bg-success-soft text-success",
    dot: "bg-success",
  },
  EXPIRED: {
    label: "Expired",
    badge: "bg-muted text-muted-foreground",
    dot: "bg-muted-foreground",
  },
};

function formatDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PasswordResetRequestsPanel() {
  const requests = useSyncExternalStore(
    subscribeMockAuthStore,
    loadResetRequests,
    getServerResetRequestsSnapshot,
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selectedRequest, setSelectedRequest] =
    useState<PasswordResetRequest | null>(null);
  const [generatedCredential, setGeneratedCredential] = useState<{
    requestId: string;
    tempPassword: string;
    expiresAt: string;
  } | null>(null);
  const [showTempPassword, setShowTempPassword] = useState(true);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const filtered = requests.filter((req) => {
    const matchesStatus =
      statusFilter === "ALL" || req.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      req.businessName.toLowerCase().includes(q) ||
      req.ownerName.toLowerCase().includes(q) ||
      req.ownerEmail.toLowerCase().includes(q) ||
      req.requestCode.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  function openRequest(req: PasswordResetRequest) {
    setSelectedRequest(req);
    setCopied(false);
    if (generatedCredential && generatedCredential.requestId !== req.id) {
      setGeneratedCredential(null);
    }
  }

  function closeModal() {
    setSelectedRequest(null);
    setGeneratedCredential(null);
    setCopied(false);
  }

  function handleApprove(req: PasswordResetRequest) {
    try {
      const { request } = approveOwnerResetRequest(req.id);
      setSelectedRequest(request);
      setFeedback({
        tone: "success",
        message: `Reset request ${request.requestCode} approved for ${request.businessName}. You can now generate a temporary password.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message:
          err instanceof Error ? err.message : "Failed to approve request.",
      });
    }
  }

  function handleReject(req: PasswordResetRequest) {
    try {
      const updated = rejectOwnerResetRequest(req.id);
      setSelectedRequest(updated);
      setGeneratedCredential(null);
      setFeedback({
        tone: "success",
        message: `Reset request ${updated.requestCode} for ${updated.businessName} has been rejected.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message:
          err instanceof Error ? err.message : "Failed to reject request.",
      });
    }
  }

  function handleGenerateTempPassword(req: PasswordResetRequest) {
    try {
      const result = generateOwnerTempPasswordForRequest(req.id);
      setSelectedRequest(result.request);
      setGeneratedCredential({
        requestId: result.request.id,
        tempPassword: result.tempPassword,
        expiresAt: result.expiresAt,
      });
      setShowTempPassword(true);
      setCopied(false);
      // SECURITY: Never include the temporary password inside notifications/toasts
      setFeedback({
        tone: "success",
        message: `Temporary password generated for ${result.request.businessName} (expires in 1 hour). Deliver it securely from the review dialog.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to generate temporary password.",
      });
    }
  }

  async function handleCopy() {
    if (!generatedCredential) return;
    try {
      await navigator.clipboard.writeText(generatedCredential.tempPassword);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setFeedback({
        tone: "error",
        message: "Clipboard copy failed. Please copy the password manually.",
      });
    }
  }

  const activeCredential =
    selectedRequest &&
    generatedCredential &&
    generatedCredential.requestId === selectedRequest.id
      ? generatedCredential
      : null;

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          role="status"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium",
            feedback.tone === "success"
              ? "border-success/25 bg-success-soft text-success"
              : "border-danger/25 bg-danger-soft text-danger",
          )}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{feedback.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="cursor-pointer rounded p-1 hover:bg-black/5"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <section className="min-w-0 rounded-xl border border-[#eaecf0] bg-card shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2f4f7] px-4 py-4 sm:px-6">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search business, owner, or email..."
              aria-label="Search password reset requests"
              className="h-9 bg-[#f8f9fc] pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                "ALL",
                "PENDING",
                "APPROVED",
                "REJECTED",
                "COMPLETED",
                "EXPIRED",
              ] as StatusFilter[]
            ).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={cn(
                  "cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors",
                  statusFilter === status
                    ? "bg-[#0d3b29] text-white"
                    : "bg-[#f8f9fc] text-[#475467] hover:bg-muted",
                )}
              >
                {status === "ALL" ? "All" : STATUS_STYLE[status].label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <KeyRound className="mx-auto size-7 text-muted-foreground" />
            <p className="mt-3 text-sm font-semibold text-[#101828]">
              No password reset requests found
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              Requests submitted from the Business Owner Forgot Password page
              will appear here for review.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#f2f4f7] bg-[#f9fafb] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  <th className="px-5 py-3 sm:px-6">Business Name</th>
                  <th className="px-4 py-3">Owner Name</th>
                  <th className="px-4 py-3">Owner Email</th>
                  <th className="px-4 py-3">Request Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right sm:px-6">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f4f7] text-xs">
                {filtered.map((req) => {
                  const style = STATUS_STYLE[req.status];
                  return (
                    <tr key={req.id} className="hover:bg-[#f9fafb]/80">
                      <td className="px-5 py-3.5 sm:px-6">
                        <p className="font-semibold text-[#101828]">
                          {req.businessName}
                        </p>
                        <p className="mt-0.5 font-mono text-[10px] text-[#98a2b3]">
                          {req.requestCode}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#344054]">
                        {req.ownerName}
                      </td>
                      <td className="px-4 py-3.5 text-[#475467]">
                        {req.ownerEmail}
                      </td>
                      <td className="px-4 py-3.5 text-[#475467]">
                        {formatDateTime(req.requestedAt)}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            style.badge,
                          )}
                        >
                          <span
                            className={cn("size-1.5 rounded-full", style.dot)}
                          />
                          {style.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right sm:px-6">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openRequest(req)}
                          className="h-8 px-3 text-xs font-semibold"
                        >
                          {req.status === "PENDING" ? "Review" : "View"}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {selectedRequest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="owner-reset-review-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#f2f4f7] pb-4">
              <div>
                <p className="font-mono text-[11px] font-semibold text-primary">
                  {selectedRequest.requestCode}
                </p>
                <h3
                  id="owner-reset-review-title"
                  className="mt-0.5 text-base font-bold text-[#101828]"
                >
                  Password Reset Request
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close review modal"
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#667085] hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>

            <dl className="mt-4 space-y-3 rounded-xl border border-[#eaecf0] bg-[#f8f9fc] p-4 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[#667085]">Business Name</dt>
                <dd className="font-semibold text-[#101828]">
                  {selectedRequest.businessName}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[#667085]">Owner Name</dt>
                <dd className="font-medium text-[#101828]">
                  {selectedRequest.ownerName}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[#667085]">Owner Email</dt>
                <dd className="break-all font-medium text-[#344054]">
                  {selectedRequest.ownerEmail}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-[#667085]">Requested At</dt>
                <dd className="text-[#344054]">
                  {formatDateTime(selectedRequest.requestedAt)}
                </dd>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <dt className="text-[#667085]">Status</dt>
                <dd>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      STATUS_STYLE[selectedRequest.status].badge,
                    )}
                  >
                    {STATUS_STYLE[selectedRequest.status].label}
                  </span>
                </dd>
              </div>
              {selectedRequest.note && (
                <div className="border-t border-[#eaecf0] pt-2.5">
                  <dt className="text-[#667085]">Notes</dt>
                  <dd className="mt-1 text-[#344054]">{selectedRequest.note}</dd>
                </div>
              )}
            </dl>

            {activeCredential && (
              <div className="mt-4 rounded-xl border border-primary/25 bg-secondary/45 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                    Secure Delivery Credential (One-Time View)
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning">
                    <Clock className="size-3" />
                    Expires in 1 hour
                  </span>
                </div>

                <div className="mt-2.5 flex items-center gap-2">
                  <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-input bg-card px-3 py-2 font-mono text-sm font-semibold text-[#101828]">
                    {showTempPassword
                      ? activeCredential.tempPassword
                      : "••••••••••••••"}
                  </code>
                  <button
                    type="button"
                    onClick={() => setShowTempPassword((p) => !p)}
                    aria-label={
                      showTempPassword ? "Hide password" : "Show password"
                    }
                    className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-input bg-card text-[#475467] hover:bg-muted"
                  >
                    {showTempPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopy}
                  className="mt-3 w-full gap-1.5 bg-card font-semibold"
                >
                  {copied ? (
                    <>
                      <Check className="size-3.5 text-success" />
                      <span className="text-success">Copied Securely</span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" />
                      <span>Copy Temporary Password</span>
                    </>
                  )}
                </Button>

                <p className="mt-2.5 text-[11px] leading-relaxed text-secondary-foreground">
                  Deliver this temporary password to the verified Business Owner
                  through a secure channel. Never send it in URLs or logs. The
                  Owner will be forced to change it immediately after login.
                </p>
              </div>
            )}

            <div className="mt-5 flex items-start gap-2 rounded-xl border border-[#eaecf0] bg-[#f8f9fc] px-3.5 py-2.5 text-[11px] text-[#667085]">
              <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <p>
                Mock frontend workflow: real password generation, hashing,
                1-hour expiration, and secure delivery must be enforced by the
                backend API.
              </p>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#f2f4f7] pt-4">
              {selectedRequest.status === "PENDING" && (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleReject(selectedRequest)}
                    className="border-danger/30 text-danger hover:bg-danger-soft"
                  >
                    Reject Request
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleApprove(selectedRequest)}
                    className="bg-[#0d3b29] font-semibold hover:bg-primary"
                  >
                    Approve Request
                  </Button>
                </>
              )}

              {(selectedRequest.status === "APPROVED" ||
                selectedRequest.status === "EXPIRED") && (
                <Button
                  type="button"
                  onClick={() => handleGenerateTempPassword(selectedRequest)}
                  className="bg-[#0d3b29] font-semibold hover:bg-primary"
                >
                  <KeyRound className="size-4" />
                  <span>
                    {activeCredential
                      ? "Regenerate Temporary Password"
                      : "Generate Temporary Password"}
                  </span>
                </Button>
              )}

              <Button type="button" variant="outline" onClick={closeModal}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
