"use client";

import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Inbox,
  Search,
  X,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { ApplicationDetailDrawer } from "@/components/admin/ApplicationDetailDrawer";
import {
  ApprovalQueueError,
  ApprovalQueueSkeleton,
} from "@/components/admin/ApprovalQueueStates";
import { ApprovalStats } from "@/components/admin/ApprovalStats";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getServerApplicationsSnapshot,
  isPendingStatus,
  loadApplications,
  subscribeApplications,
  updateApplicationStatusInStore,
  type ApprovalQueueStatus,
  type BusinessApplicationRecord,
} from "@/lib/business-applications-store";
import { cn } from "@/lib/utils";

type StatusFilter =
  | "PENDING_ALL"
  | "ALL"
  | "AWAITING_REVIEW"
  | "PENDING_MOTI"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED";

type DateFilter = "7D" | "30D" | "ALL";

const STATUS_BADGE: Record<
  ApprovalQueueStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  AWAITING_REVIEW: {
    label: "Awaiting Review",
    badgeClass: "bg-warning-soft text-warning",
    dotClass: "bg-warning",
  },
  PENDING_MOTI: {
    label: "Pending MOTI",
    badgeClass: "bg-success-soft text-success",
    dotClass: "bg-success",
  },
  IN_REVIEW: {
    label: "In Review",
    badgeClass: "bg-info-soft text-info",
    dotClass: "bg-info",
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
  const applications = useSyncExternalStore(
    subscribeApplications,
    loadApplications,
    getServerApplicationsSnapshot,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("PENDING_ALL");
  const [dateFilter, setDateFilter] = useState<DateFilter>("ALL");

  const [selectedApp, setSelectedApp] =
    useState<BusinessApplicationRecord | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  function handleRetry() {
    setErrorMessage(null);
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
    }, 400);
  }

  function handleApprove(app: BusinessApplicationRecord) {
    try {
      updateApplicationStatusInStore(app.id, "APPROVED");
      setSelectedApp(null);
      setFeedback({
        tone: "success",
        message: `${app.legalCompanyName} has been approved and removed from the pending queue.`,
      });
    } catch {
      setFeedback({
        tone: "error",
        message: `Failed to approve ${app.legalCompanyName}. Please try again.`,
      });
    }
  }

  function handleReject(app: BusinessApplicationRecord) {
    try {
      updateApplicationStatusInStore(app.id, "REJECTED");
      setSelectedApp(null);
      setFeedback({
        tone: "success",
        message: `${app.legalCompanyName} has been rejected and removed from the pending queue.`,
      });
    } catch {
      setFeedback({
        tone: "error",
        message: `Failed to reject ${app.legalCompanyName}. Please try again.`,
      });
    }
  }

  function handleExportCsv(rows: BusinessApplicationRecord[]) {
    try {
      const header = [
        "Application Code",
        "Business Name",
        "Applicant",
        "Email",
        "Trade License",
        "Country",
        "Status",
      ];
      const csvLines = [
        header.join(","),
        ...rows.map((r) =>
          [
            r.applicationCode,
            `"${r.legalCompanyName.replaceAll('"', '""')}"`,
            `"${r.firstName} ${r.lastName}"`,
            r.workEmail,
            r.tradeLicenseNumber ?? "N/A",
            r.country,
            r.status,
          ].join(","),
        ),
      ];
      const blob = new Blob([csvLines.join("\n")], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "warka-approval-queue.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setFeedback({
        tone: "error",
        message: "Unable to export CSV in this browser context.",
      });
    }
  }

  if (isLoading) {
    return <ApprovalQueueSkeleton />;
  }

  if (errorMessage) {
    return <ApprovalQueueError message={errorMessage} onRetry={handleRetry} />;
  }

  const countries = Array.from(new Set(applications.map((a) => a.country)));
  const pendingCount = applications.filter((a) =>
    isPendingStatus(a.status),
  ).length;
  const approvedCount = applications.filter(
    (a) => a.status === "APPROVED",
  ).length;
  const flaggedCount = applications.filter(
    (a) => a.flagged || a.status === "REJECTED",
  ).length;

  const filteredApplications = applications.filter((app) => {
    const matchesStatus =
      statusFilter === "ALL"
        ? true
        : statusFilter === "PENDING_ALL"
          ? isPendingStatus(app.status)
          : app.status === statusFilter;

    const matchesCountry =
      countryFilter === "ALL" || app.country === countryFilter;

    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      app.legalCompanyName.toLowerCase().includes(q) ||
      app.applicationCode.toLowerCase().includes(q) ||
      `${app.firstName} ${app.lastName}`.toLowerCase().includes(q) ||
      (app.tradeLicenseNumber ?? "").toLowerCase().includes(q);

    const matchesDate = (() => {
      if (dateFilter === "ALL") return true;
      const submittedMs = Date.parse(app.submittedAt);
      if (Number.isNaN(submittedMs)) return true;
      const days = dateFilter === "7D" ? 7 : 30;
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      return submittedMs >= cutoff;
    })();

    return matchesStatus && matchesCountry && matchesQuery && matchesDate;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-primary">
            Platform Verification / Merchant Approvals
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#101828]">
            Pending Merchant Verification Requests
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#667085] sm:text-sm">
            Review applicant credentials, verify trade registrations, and audit
            submitted business applications.
          </p>
        </div>

        <span className="inline-flex items-center gap-2 rounded-full border border-[#bce3ce] bg-success-soft px-3.5 py-1.5 text-xs font-semibold text-success">
          <span className="size-2 rounded-full bg-success" />
          <span>Registry Synced: 4m ago</span>
        </span>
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

      {/* 3 Summary Cards */}
      <ApprovalStats
        pendingCount={pendingCount}
        approvedCount={approvedCount}
        flaggedCount={flaggedCount}
      />

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#eaecf0] bg-card p-3 shadow-2xs">
        <div className="relative w-full min-w-0 sm:min-w-[210px] sm:flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#98a2b3]"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by business name, license #..."
            aria-label="Search applications"
            className="h-9 bg-[#f8f9fc] pl-8 text-xs"
          />
        </div>

        <div className="relative w-full sm:w-auto">
          <select
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            aria-label="Filter by country"
            className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pl-3 pr-8 text-xs font-medium text-[#344054] outline-none focus:border-primary sm:w-auto"
          >
            <option value="ALL">All Countries</option>
            {countries.map((country) => (
              <option key={country} value={country}>
                {country}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#667085]" />
        </div>

        <div className="relative w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            aria-label="Filter by status"
            className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pl-3 pr-8 text-xs font-medium text-[#344054] outline-none focus:border-primary sm:w-auto"
          >
            <option value="PENDING_ALL">Status: Pending Review</option>
            <option value="ALL">Status: All Applications</option>
            <option value="AWAITING_REVIEW">Awaiting Review</option>
            <option value="PENDING_MOTI">Pending MOTI</option>
            <option value="IN_REVIEW">In Review</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#667085]" />
        </div>

        <div className="relative w-full sm:w-auto">
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilter)}
            aria-label="Filter by date range"
            className="h-9 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pl-3 pr-8 text-xs font-medium text-[#344054] outline-none focus:border-primary sm:w-auto"
          >
            <option value="ALL">All Dates</option>
            <option value="7D">Last 7 Days</option>
            <option value="30D">Last 30 Days</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#667085]" />
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => handleExportCsv(filteredApplications)}
          className="h-9 w-full gap-1.5 px-3 text-xs font-semibold text-[#344054] sm:w-auto"
        >
          <Download className="size-3.5" />
          <span>Export CSV</span>
        </Button>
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
              {searchQuery ||
              countryFilter !== "ALL" ||
              statusFilter !== "PENDING_ALL" ||
              dateFilter !== "ALL"
                ? "No merchant applications match your active filters."
                : "All pending business registrations have been reviewed."}
            </p>
            {(searchQuery ||
              countryFilter !== "ALL" ||
              statusFilter !== "PENDING_ALL" ||
              dateFilter !== "ALL") && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setCountryFilter("ALL");
                  setStatusFilter("PENDING_ALL");
                  setDateFilter("ALL");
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
          onClose={() => setSelectedApp(null)}
          onApprove={handleApprove}
          onReject={handleReject}
        />
      )}
    </div>
  );
}
