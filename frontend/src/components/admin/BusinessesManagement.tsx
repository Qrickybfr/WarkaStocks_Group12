"use client";

import {
  Ban,
  Building2,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  Lock,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  BusinessActionModal,
  type BusinessActionType,
} from "@/components/admin/BusinessActionModal";
import { PasswordResetRequestsPanel } from "@/components/admin/PasswordResetRequestsPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getServerApplicationsSnapshot,
  loadApplications,
  subscribeApplications,
  updateApplicationStatusInStore,
  type BusinessApplicationRecord,
} from "@/lib/business-applications-store";
import {
  getServerResetRequestsSnapshot,
  loadResetRequests,
  subscribeMockAuthStore,
} from "@/lib/mock-auth-store";
import { cn } from "@/lib/utils";

type AdminTab = "businesses" | "password-resets";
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
  const searchParams = useSearchParams();
  const initialTab: AdminTab =
    searchParams.get("tab") === "password-resets"
      ? "password-resets"
      : "businesses";

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const records = useSyncExternalStore(
    subscribeApplications,
    loadApplications,
    getServerApplicationsSnapshot,
  );
  const resetRequests = useSyncExternalStore(
    subscribeMockAuthStore,
    loadResetRequests,
    getServerResetRequestsSnapshot,
  );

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

  const pendingResetCount = resetRequests.filter(
    (r) => r.status === "PENDING",
  ).length;

  const registeredBusinesses = records.filter(
    (r) => r.status === "APPROVED" || r.status === "SUSPENDED",
  );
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

  function handleConfirmAction() {
    if (!pendingAction) return;
    const { business, action } = pendingAction;
    updateApplicationStatusInStore(
      business.id,
      action === "reactivate" ? "APPROVED" : "SUSPENDED",
    );
    setPendingAction(null);
    setFeedback({
      tone: "success",
      message: `${business.legalCompanyName} has been ${
        action === "suspend" ? "suspended" : "reactivated"
      }.`,
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Platform Administration"
        title="Businesses"
        description="Manage registered business accounts and review Business Owner password reset requests."
      />

      {/* Tabs */}
      <div
        className="flex gap-6 overflow-x-auto border-b border-border"
        role="tablist"
        aria-label="Business management sections"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "businesses"}
          onClick={() => setActiveTab("businesses")}
          className={cn(
            "-mb-px inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-1 py-3 text-sm font-medium transition-colors",
            activeTab === "businesses"
              ? "border-primary font-semibold text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          <Building2 className="size-4" />
          <span>Registered Businesses</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "password-resets"}
          onClick={() => setActiveTab("password-resets")}
          className={cn(
            "-mb-px inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-1 py-3 text-sm font-medium transition-colors",
            activeTab === "password-resets"
              ? "border-primary font-semibold text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          <KeyRound className="size-4" />
          <span>Password Reset Requests</span>
          {pendingResetCount > 0 && (
            <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-bold text-warning">
              {pendingResetCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === "password-resets" ? (
        <PasswordResetRequestsPanel />
      ) : (
        <div className="space-y-5">
          {feedback && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-xs font-medium text-success"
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
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#98a2b3]" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search business or owner..."
                  aria-label="Search registered businesses"
                  className="h-9 bg-[#f8f9fc] pl-9 text-xs"
                />
              </div>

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

            {filtered.length === 0 ? (
              <div className="px-6 py-12 text-center text-xs text-[#667085]">
                No registered businesses match your filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#f2f4f7] bg-[#f9fafb] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                      <th className="px-5 py-3 sm:px-6">Business Name</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Registration Date</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right sm:px-6">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f2f4f7] text-xs">
                    {filtered.map((business) => {
                      const isActive = business.status === "APPROVED";
                      return (
                        <tr key={business.id} className="hover:bg-[#f9fafb]/80">
                          <td className="px-5 py-3.5 font-semibold text-[#101828] sm:px-6">
                            {business.legalCompanyName}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-medium text-[#101828]">
                              {business.firstName} {business.lastName}
                            </p>
                            <p className="text-[11px] text-[#667085]">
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
          </section>

          <div className="flex items-center gap-2.5 rounded-xl border border-primary/15 bg-secondary/45 px-4 py-3 text-xs text-secondary-foreground">
            <Lock className="size-4 shrink-0 text-primary" />
            <p>
              <strong>Privacy by Design:</strong> Super Admin sees account and
              registration status only — never business sales, stock, or
              customer records.
            </p>
          </div>
        </div>
      )}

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
