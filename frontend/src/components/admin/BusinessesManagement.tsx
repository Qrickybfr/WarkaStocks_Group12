"use client";

import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  ChevronDown,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  BusinessActionModal,
  type BusinessActionType,
} from "@/components/admin/BusinessActionModal";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getServerApplicationsSnapshot,
  isPendingStatus,
  loadApplications,
  subscribeApplications,
  updateApplicationStatusInStore,
  type BusinessApplicationRecord,
} from "@/lib/business-applications-store";
import { cn } from "@/lib/utils";

type BusinessStatusFilter = "ALL" | "APPROVED" | "SUSPENDED";

function formatDisplayDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

export function BusinessesManagement() {
  const records = useSyncExternalStore(
    subscribeApplications,
    loadApplications,
    getServerApplicationsSnapshot,
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<BusinessStatusFilter>("ALL");
  const [pendingAction, setPendingAction] = useState<{
    business: BusinessApplicationRecord;
    action: BusinessActionType;
  } | null>(null);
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

  function handleConfirmAction() {
    if (!pendingAction) return;
    const { business, action } = pendingAction;
    const nextStatus = action === "reactivate" ? "APPROVED" : "SUSPENDED";

    try {
      updateApplicationStatusInStore(business.id, nextStatus);
      setPendingAction(null);
      setFeedback({
        tone: "success",
        message: `${business.legalCompanyName} has been ${
          action === "suspend" ? "suspended" : "reactivated"
        }.`,
      });
    } catch {
      setFeedback({
        tone: "error",
        message: `Unable to update status for ${business.legalCompanyName}. Please try again.`,
      });
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-5 animate-pulse" aria-busy="true">
        <div className="space-y-2">
          <div className="h-7 w-40 rounded-lg bg-muted" />
          <div className="h-4 w-72 rounded bg-muted" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[#eaecf0] bg-card"
            />
          ))}
        </div>
        <div className="h-80 rounded-xl border border-[#eaecf0] bg-card" />
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div
        role="alert"
        className="flex flex-col items-center justify-center rounded-2xl border border-danger/25 bg-card px-6 py-14 text-center shadow-xs"
      >
        <div className="flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
          <AlertCircle className="size-6" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-[#101828]">
          Unable to load registered businesses
        </h2>
        <p className="mt-1 max-w-md text-xs text-[#667085]">{errorMessage}</p>
        <Button type="button" onClick={handleRetry} className="mt-5 gap-2">
          <RefreshCw className="size-4" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  const registeredBusinesses = records.filter(
    (r) => r.status === "APPROVED" || r.status === "SUSPENDED",
  );
  const totalCount = registeredBusinesses.length;
  const pendingCount = records.filter((r) => isPendingStatus(r.status)).length;
  const activeCount = registeredBusinesses.filter(
    (r) => r.status === "APPROVED",
  ).length;
  const suspendedCount = registeredBusinesses.filter(
    (r) => r.status === "SUSPENDED",
  ).length;

  const filtered = registeredBusinesses.filter((item) => {
    const matchesStatus =
      statusFilter === "ALL" ? true : item.status === statusFilter;

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.legalCompanyName.toLowerCase().includes(q) ||
      `${item.firstName} ${item.lastName}`.toLowerCase().includes(q) ||
      item.workEmail.toLowerCase().includes(q);

    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Platform Administration"
        title="Businesses"
        description="Manage approved business accounts across Active and Suspended states."
        actions={
          <Link
            href="/admin/approvals"
            className="inline-flex h-10 items-center rounded-lg border border-input bg-card px-4 text-xs font-semibold text-[#344054] hover:bg-muted/60"
          >
            Approval Queue ({pendingCount} Pending)
          </Link>
        }
      />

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

      {/* Status Overview Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#eaecf0] bg-card p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
            Total Registered Businesses
          </p>
          <p className="mt-2 text-2xl font-bold text-[#101828]">{totalCount}</p>
        </div>
        <div className="rounded-xl border border-[#eaecf0] bg-card p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
            Active
          </p>
          <p className="mt-2 text-2xl font-bold text-success">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-[#eaecf0] bg-card p-4 shadow-2xs">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
            Suspended
          </p>
          <p className="mt-2 text-2xl font-bold text-danger">
            {suspendedCount}
          </p>
        </div>
      </div>

      {/* Main Businesses Table Card */}
      <section className="min-w-0 rounded-xl border border-[#eaecf0] bg-card shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f2f4f7] px-5 py-4 sm:px-6">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search business or owner..."
              aria-label="Search registered businesses"
              className="h-9 bg-[#f8f9fc] pl-9 text-xs"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-[#667085]">Status:</span>
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(e.target.value as BusinessStatusFilter)
                }
                aria-label="Filter businesses by status"
                className="h-9 cursor-pointer appearance-none rounded-lg border border-input bg-[#f8f9fc] pl-3 pr-8 text-xs font-medium text-[#344054] outline-none focus:border-primary"
              >
                <option value="ALL">All Statuses</option>
                <option value="APPROVED">Active</option>
                <option value="SUSPENDED">Suspended</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[#667085]" />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Building2 className="size-5" />
            </div>
            <h2 className="mt-3 text-sm font-semibold text-[#101828]">
              No businesses found
            </h2>
            <p className="mt-1 max-w-sm text-xs text-[#667085]">
              {searchQuery || statusFilter !== "ALL"
                ? "No registered businesses match your current search or status filter."
                : "Approved businesses from the Approval Queue will appear here."}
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
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#f2f4f7] bg-[#f9fafb] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                  <th className="px-5 py-3 sm:px-6">Business Name</th>
                  <th className="px-4 py-3">Owner Name</th>
                  <th className="px-4 py-3">Registration Date</th>
                  <th className="px-4 py-3">Business Status</th>
                  <th className="px-5 py-3 text-right sm:px-6">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f2f4f7] text-xs">
                {filtered.map((business) => {
                  const isActive = business.status === "APPROVED";

                  return (
                    <tr key={business.id} className="hover:bg-[#f9fafb]/80">
                      <td className="px-5 py-3.5 sm:px-6">
                        <p className="font-semibold text-[#101828]">
                          {business.legalCompanyName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#667085]">
                          {business.city}, {business.country}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="font-medium text-[#101828]">
                          {business.firstName} {business.lastName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#667085]">
                          {business.workEmail}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 text-[#475467]">
                        {formatDisplayDate(business.submittedAt)}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            isActive
                              ? "bg-success-soft text-success"
                              : "bg-danger-soft text-danger",
                          )}
                        >
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              isActive ? "bg-success" : "bg-danger",
                            )}
                          />
                          {isActive ? "Active" : "Suspended"}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right sm:px-6">
                        {isActive ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPendingAction({
                                business,
                                action: "suspend",
                              })
                            }
                            className="h-8 gap-1 border-danger/30 px-3 text-xs font-semibold text-danger hover:bg-danger-soft"
                          >
                            <Ban className="size-3.5" />
                            <span>Suspend</span>
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setPendingAction({
                                business,
                                action: "reactivate",
                              })
                            }
                            className="h-8 gap-1 border-primary/30 px-3 text-xs font-semibold text-primary hover:bg-secondary"
                          >
                            <RotateCcw className="size-3.5" />
                            <span>Reactivate</span>
                          </Button>
                        )}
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
            Showing {filtered.length} of {totalCount} registered businesses
          </span>
          <span>Account status management only</span>
        </div>
      </section>

      {/* Data Privacy Restriction Banner */}
      <div className="flex items-center gap-2.5 rounded-xl border border-primary/15 bg-secondary/45 px-4 py-3 text-xs text-secondary-foreground">
        <Lock className="size-4 shrink-0 text-primary" />
        <p>
          <strong>Data Privacy Enforcement:</strong> Super Admin views account
          and registration status only. Business stock, sales, customers, and
          financial reports are never exposed here.
        </p>
      </div>

      {pendingAction && (
        <BusinessActionModal
          business={pendingAction.business}
          action={pendingAction.action}
          onCancel={() => setPendingAction(null)}
          onConfirm={handleConfirmAction}
        />
      )}
    </div>
  );
}
