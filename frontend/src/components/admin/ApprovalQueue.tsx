"use client";

import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Inbox,
  Search,
  X,
} from "lucide-react";
import { useState } from "react";
import { ApplicationDetailDrawer } from "@/components/admin/ApplicationDetailDrawer";
import {
  BusinessActionModal,
  type BusinessActionType,
} from "@/components/admin/BusinessActionModal";
import {
  ApprovalQueueError,
  ApprovalQueueSkeleton,
} from "@/components/admin/ApprovalQueueStates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  isPendingStatus,
  type ApprovalQueueStatus,
  type BusinessApplicationRecord,
} from "@/lib/business-applications-store";
import { getErrorMessage } from "@/lib/errors";
import {
  useAdminApplications,
  useUpdateBusinessApproval,
} from "@/lib/hooks/platform/use-admin";
import { cn } from "@/lib/utils";

type StatusFilter =
  | "ALL"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";

const STATUS_BADGE: Record<
  ApprovalQueueStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  AWAITING_REVIEW: {
    label: "Awaiting Review",
    badgeClass: "bg-warning-soft text-warning",
    dotClass: "bg-warning",
  },
  APPROVED: {
    label: "Approved",
    badgeClass: "bg-success-soft text-success",
    dotClass: "bg-success",
  },
  REJECTED: {
    label: "Rejected",
    badgeClass: "bg-danger-soft text-danger",
    dotClass: "bg-danger",
  },
  SUSPENDED: {
    label: "Suspended",
    badgeClass: "bg-danger-soft text-danger",
    dotClass: "bg-danger",
  },
};

export function ApprovalQueue() {
  const applicationsQuery = useAdminApplications();
  const updateApproval = useUpdateBusinessApproval();
  const applications = applicationsQuery.data ?? [];
  const isLoading = applicationsQuery.isLoading;
  const errorMessage = applicationsQuery.isError
    ? getErrorMessage(applicationsQuery.error)
    : null;

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const [selectedApp, setSelectedApp] =
    useState<BusinessApplicationRecord | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    app: BusinessApplicationRecord;
    action: BusinessActionType;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  function handleRetry() {
    void applicationsQuery.refetch();
  }

  async function handleApprove(app: BusinessApplicationRecord) {
    if (updateApproval.isPending) return;
    try {
      await updateApproval.mutateAsync({ id: app.id, action: "approve" });
      setSelectedApp(null);
      setFeedback({
        tone: "success",
        message: `${app.legalCompanyName} has been approved.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  async function handleReject(app: BusinessApplicationRecord) {
    if (updateApproval.isPending) return;
    try {
      await updateApproval.mutateAsync({ id: app.id, action: "reject" });
      setSelectedApp(null);
      setFeedback({
        tone: "success",
        message: `${app.legalCompanyName} has been rejected.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  async function handleConfirmBusinessAction() {
    if (!pendingAction || updateApproval.isPending) return;
    const { app, action } = pendingAction;
    try {
      await updateApproval.mutateAsync({ id: app.id, action });
      setPendingAction(null);
      setFeedback({
        tone: "success",
        message:
          action === "suspend"
            ? `${app.legalCompanyName} has been suspended.`
            : `${app.legalCompanyName} has been reactivated.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  if (isLoading) {
    return <ApprovalQueueSkeleton />;
  }

  if (errorMessage) {
    return <ApprovalQueueError message={errorMessage} onRetry={handleRetry} />;
  }

  const filteredApplications = applications.filter((app) => {
    const matchesStatus =
      statusFilter === "ALL"
        ? true
        : statusFilter === "UNDER_REVIEW"
          ? isPendingStatus(app.status)
          : app.status === statusFilter;

    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      app.legalCompanyName.toLowerCase().includes(q) ||
      app.applicationCode.toLowerCase().includes(q) ||
      `${app.firstName} ${app.lastName}`.toLowerCase().includes(q) ||
      (app.tradeLicenseNumber ?? "").toLowerCase().includes(q);

    return matchesStatus && matchesQuery;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Approval Queue
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Review and manage business registration applications.
        </p>
      </div>

      {/* Action Feedback Banner */}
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
            aria-label="Dismiss notification"
            className="cursor-pointer rounded p-1 hover:bg-black/5"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="relative w-full min-w-0 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search business or applicant..."
            aria-label="Search applications"
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "ALL", label: "All" },
              { value: "UNDER_REVIEW", label: "Under Review" },
              { value: "APPROVED", label: "Approved" },
              { value: "REJECTED", label: "Rejected" },
              { value: "SUSPENDED", label: "Suspended" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={cn(
                "min-h-9 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors",
                statusFilter === tab.value
                  ? "bg-primary text-primary-foreground"
                  : "border border-input bg-card text-muted-foreground hover:bg-muted",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Verification Queue Table */}
      <section className="min-w-0 rounded-xl border border-[#eaecf0] bg-card shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f2f4f7] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <h2 className="text-sm font-bold text-[#101828]">
              Verification Queue
            </h2>
            <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-success">
              {filteredApplications.length} Total
            </span>
          </div>
          <span className="text-xs text-[#667085]">
            Sorted by: <strong className="text-[#101828]">Newest</strong>
          </span>
        </div>

        {filteredApplications.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Inbox className="size-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-[#101828]">
              No applications in this view
            </h3>
            <p className="mt-1 max-w-sm text-xs text-[#667085]">
              {searchQuery || statusFilter !== "ALL"
                ? "No merchant applications match your active filters."
                : "All pending business registrations have been reviewed."}
            </p>
            {(searchQuery || statusFilter !== "ALL") && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("ALL");
                }}
                className="mt-4"
              >
                Reset filters
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#f2f4f7] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  <th className="px-5 py-3 sm:px-6">Business Entity</th>
                  <th className="px-4 py-3">Applicant</th>
                  <th className="px-4 py-3">License / Reg #</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right sm:px-6">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f4f7] text-xs">
                {filteredApplications.map((app) => {
                  const badge = STATUS_BADGE[app.status];
                  const selected = selectedApp?.id === app.id;
                  return (
                    <tr
                      key={app.id}
                      onClick={() => setSelectedApp(app)}
                      className={cn(
                        "cursor-pointer transition-colors hover:bg-[#f9fafb]",
                        selected && "bg-secondary/35",
                      )}
                    >
                      <td className="px-5 py-3.5 sm:px-6">
                        <div className="flex items-start gap-2">
                          <span
                            className={cn(
                              "mt-1.5 size-1.5 shrink-0 rounded-full",
                              badge.dotClass,
                            )}
                          />
                          <div>
                            <p className="font-semibold text-[#101828]">
                              {app.legalCompanyName}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#667085]">
                              {app.applicationCode} &bull; {app.submittedLabel}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#101828]">
                          {app.firstName} {app.lastName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#667085]">
                          {app.corporateRole}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-[11px] text-[#475467]">
                        {app.tradeLicenseNumber || "Not provided"}
                      </td>

                      <td className="px-4 py-3.5 text-[#475467]">
                        {app.city}, {app.country}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            badge.badgeClass,
                          )}
                        >
                          <span
                            className={cn("size-1.5 rounded-full", badge.dotClass)}
                          />
                          {badge.label}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right sm:px-6">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {app.status === "APPROVED" ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={updateApproval.isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingAction({ app, action: "suspend" });
                              }}
                              className="h-7 px-2 text-[11px] text-danger hover:bg-danger-soft"
                            >
                              Suspend
                            </Button>
                          ) : app.status === "SUSPENDED" ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={updateApproval.isPending}
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingAction({ app, action: "reactivate" });
                              }}
                              className="h-7 px-2 text-[11px] text-success hover:bg-success-soft"
                            >
                              Reactivate
                            </Button>
                          ) : null}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedApp(app);
                            }}
                            aria-label={`Review ${app.legalCompanyName}`}
                            className={cn(
                              "inline-flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors",
                              selected
                                ? "bg-secondary text-primary"
                                : "text-[#667085] hover:bg-secondary hover:text-primary",
                            )}
                          >
                            <Eye className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f2f4f7] px-5 py-3 text-[11px] text-[#667085] sm:px-6">
          <span>
            Showing{" "}
            {filteredApplications.length === 0
              ? "0"
              : `1\u2013${filteredApplications.length}`}{" "}
            of {applications.length} applications
          </span>

          <div className="flex items-center gap-2">
            <span>Page 1 of 1</span>
            <button
              type="button"
              disabled
              aria-label="Previous page"
              className="flex size-6 items-center justify-center rounded border border-[#eaecf0] text-[#98a2b3] disabled:opacity-50"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <button
              type="button"
              disabled
              aria-label="Next page"
              className="flex size-6 items-center justify-center rounded border border-[#eaecf0] text-[#98a2b3] disabled:opacity-50"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </section>

      {selectedApp && (
        <ApplicationDetailDrawer
          application={selectedApp}
          isPending={updateApproval.isPending}
          onClose={() => setSelectedApp(null)}
          onApprove={handleApprove}
          onReject={handleReject}
        />
      )}

      {pendingAction && (
        <BusinessActionModal
          business={pendingAction.app}
          action={pendingAction.action}
          isPending={updateApproval.isPending}
          onCancel={() => setPendingAction(null)}
          onConfirm={() => void handleConfirmBusinessAction()}
        />
      )}
    </div>
  );
}
