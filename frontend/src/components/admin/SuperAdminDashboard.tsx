"use client";

import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Lock,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  AdminDashboardError,
  AdminDashboardSkeleton,
} from "@/components/admin/AdminDashboardStates";
import { AdminStatCards } from "@/components/admin/AdminStatCards";
import { PriorityApplicationsCard } from "@/components/admin/PriorityApplicationsCard";
import { RecentRegistrationsTable } from "@/components/admin/RecentRegistrationsTable";
import { RegistrationsTrendChart } from "@/components/admin/RegistrationsTrendChart";
import {
  BASE_TOTALS,
  INITIAL_REGISTRATIONS,
  type AdminRegistrationRecord,
  type ApplicationStatus,
} from "@/components/admin/admin-dashboard-data";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ViewState = "ready" | "loading" | "empty" | "error";

export function SuperAdminDashboard() {
  const [viewState, setViewState] = useState<ViewState>("ready");
  const [records, setRecords] =
    useState<AdminRegistrationRecord[]>(INITIAL_REGISTRATIONS);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ApplicationStatus>(
    "ALL",
  );
  const [selectedRecord, setSelectedRecord] =
    useState<AdminRegistrationRecord | null>(null);

  function triggerSimulatedRefresh() {
    setViewState("loading");
    setTimeout(() => {
      setViewState("ready");
    }, 550);
  }

  function updateRecordStatus(id: string, nextStatus: ApplicationStatus) {
    setRecords((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: nextStatus } : item,
      ),
    );
    setSelectedRecord((prev) =>
      prev && prev.id === id ? { ...prev, status: nextStatus } : prev,
    );
  }

  const activeRecords = viewState === "empty" ? [] : records;

  const deltaPending =
    records.filter((r) => r.status === "PENDING").length -
    INITIAL_REGISTRATIONS.filter((r) => r.status === "PENDING").length;
  const deltaApproved =
    records.filter((r) => r.status === "APPROVED").length -
    INITIAL_REGISTRATIONS.filter((r) => r.status === "APPROVED").length;
  const deltaSuspended =
    records.filter((r) => r.status === "SUSPENDED").length -
    INITIAL_REGISTRATIONS.filter((r) => r.status === "SUSPENDED").length;

  const summaryCounts =
    viewState === "empty"
      ? {
          totalBusinesses: 0,
          pendingApplications: 0,
          approvedBusinesses: 0,
          suspendedBusinesses: 0,
        }
      : {
          totalBusinesses: BASE_TOTALS.totalBusinesses,
          pendingApplications: BASE_TOTALS.pendingApplications + deltaPending,
          approvedBusinesses: BASE_TOTALS.approvedBusinesses + deltaApproved,
          suspendedBusinesses: BASE_TOTALS.suspendedBusinesses + deltaSuspended,
        };

  const filteredRecords = activeRecords.filter((item) => {
    const matchesStatus =
      statusFilter === "ALL" || item.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.businessName.toLowerCase().includes(q) ||
      item.ownerName.toLowerCase().includes(q) ||
      item.applicationCode.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  if (viewState === "loading") {
    return <AdminDashboardSkeleton />;
  }

  if (viewState === "error") {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
              Welcome back, Super Admin
            </h1>
            <p className="mt-0.5 text-sm text-[#667085]">
              Platform verification &amp; business governance overview
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setViewState("ready")}
          >
            Exit error preview
          </Button>
        </div>

        <AdminDashboardError
          message="Could not fetch business registration metrics from the platform service. Please retry or check your network connection."
          onRetry={triggerSimulatedRefresh}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Quick Actions */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
            Welcome back, Super Admin
          </h1>
          <p className="mt-0.5 text-xs text-[#667085] sm:text-sm">
            Here&apos;s your current platform &amp; business verification
            overview
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#eaecf0] bg-card px-3.5 text-xs font-medium text-[#344054]">
            <Calendar className="size-3.5 text-primary" />
            <span>Today, Dec 14, 2026</span>
          </span>

          <Link
            href="/admin/businesses"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-input bg-card px-3.5 text-xs font-semibold text-[#344054] transition-colors hover:bg-muted/60"
          >
            <Building2 className="size-3.5 text-primary" />
            <span>View All Businesses</span>
          </Link>

          <Link
            href="/admin/approvals"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0d3b29] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary"
          >
            <span>Review Pending Applications</span>
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
      </div>

      {/* Dev state preview bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#eaecf0] bg-card px-4 py-2 text-xs">
        <div className="flex items-center gap-2 text-[#667085]">
          <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[11px] font-semibold text-warning">
            Mock data
          </span>
          <span>Preview dashboard states:</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(["ready", "loading", "empty", "error"] as const).map((state) => (
            <button
              key={state}
              type="button"
              onClick={() =>
                state === "loading"
                  ? triggerSimulatedRefresh()
                  : setViewState(state)
              }
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors",
                viewState === state
                  ? "bg-primary text-primary-foreground"
                  : "bg-[#f8f9fc] text-[#475467] hover:bg-muted",
              )}
            >
              {state}
            </button>
          ))}
          <button
            type="button"
            onClick={triggerSimulatedRefresh}
            aria-label="Refresh dashboard"
            className="ml-1 inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#eaecf0] px-2 py-1 text-[11px] font-medium text-[#475467] hover:bg-muted"
          >
            <RefreshCw className="size-3" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 1. Summary Cards */}
      <AdminStatCards counts={summaryCounts} />

      {/* 2 & 3. Business Overview Chart + Priority Applications & Quick Actions */}
      <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <RegistrationsTrendChart />
        <PriorityApplicationsCard
          items={activeRecords}
          pendingCount={summaryCounts.pendingApplications}
          onReview={(record) => setSelectedRecord(record)}
        />
      </div>

      {/* 4. Recent Business Registrations Table */}
      <RecentRegistrationsTable
        records={filteredRecords}
        searchQuery={searchQuery}
        statusFilter={statusFilter}
        onSearchChange={setSearchQuery}
        onStatusFilterChange={setStatusFilter}
        onClearFilters={() => {
          setSearchQuery("");
          setStatusFilter("ALL");
        }}
        onReview={(record) => setSelectedRecord(record)}
      />

      {/* Privacy by Design Note */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/15 bg-secondary/45 px-4 py-3 text-xs text-secondary-foreground">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <Lock className="size-3.5" />
          </div>
          <p>
            <strong>Privacy by Design:</strong> The Super Admin oversees
            business registration status and verification compliance only and
            never accesses any business&apos;s sales, stock, or customer data.
          </p>
        </div>
        <Link
          href="/admin/approvals"
          className="font-semibold text-primary hover:underline"
        >
          Open Approval Queue &rarr;
        </Link>
      </div>

      {/* Quick Application Review Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#eaecf0] bg-card p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#f2f4f7] pb-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  {selectedRecord.applicationCode}
                </p>
                <h3
                  id="review-modal-title"
                  className="mt-0.5 text-base font-bold text-[#101828]"
                >
                  {selectedRecord.businessName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                aria-label="Close review modal"
                className="flex size-8 cursor-pointer items-center justify-center rounded-lg text-[#667085] hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>

            <dl className="mt-4 space-y-3 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-[#667085]">Owner Name</dt>
                <dd className="font-semibold text-[#101828]">
                  {selectedRecord.ownerName}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#667085]">Owner Email</dt>
                <dd className="font-medium text-[#344054]">
                  {selectedRecord.ownerEmail}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#667085]">Sector</dt>
                <dd className="font-medium text-[#344054]">
                  {selectedRecord.sector}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#667085]">Registration Date</dt>
                <dd className="font-medium text-[#344054]">
                  {selectedRecord.registrationDate}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4">
                <dt className="text-[#667085]">Current Status</dt>
                <dd>
                  <span
                    className={cn(
                      "inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      selectedRecord.status === "PENDING" &&
                        "bg-warning-soft text-warning",
                      selectedRecord.status === "APPROVED" &&
                        "bg-success-soft text-success",
                      selectedRecord.status === "SUSPENDED" &&
                        "bg-danger-soft text-danger",
                    )}
                  >
                    {selectedRecord.status}
                  </span>
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-[#f2f4f7] pt-4">
              {selectedRecord.status !== "SUSPENDED" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    updateRecordStatus(selectedRecord.id, "SUSPENDED")
                  }
                  className="border-danger/30 text-danger hover:bg-danger-soft"
                >
                  <ShieldAlert className="size-3.5" />
                  <span>Suspend</span>
                </Button>
              )}

              {selectedRecord.status !== "APPROVED" && (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    updateRecordStatus(selectedRecord.id, "APPROVED")
                  }
                >
                  <CheckCircle2 className="size-3.5" />
                  <span>Approve Business</span>
                </Button>
              )}

              <Link
                href="/admin/approvals"
                className="inline-flex h-9 items-center rounded-lg border border-input px-3 text-xs font-medium text-[#344054] hover:bg-muted"
              >
                Full Queue
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
