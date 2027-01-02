"use client";

import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  MapPin,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useState } from "react";
import {
  BusinessActionModal,
  type BusinessActionType,
} from "@/components/admin/BusinessActionModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/formatters";
import type { BusinessApplicationRecord } from "@/types/admin";
import {
  useAdminApplications,
  useCloseBusiness,
  useUpdateBusinessApproval,
} from "@/lib/hooks/platform/use-admin";
import { cn } from "@/lib/utils";

export function BusinessesManagement() {
  const applicationsQuery = useAdminApplications();
  const updateApproval = useUpdateBusinessApproval();
  const closeBusiness = useCloseBusiness();
  const isSaving = updateApproval.isPending || closeBusiness.isPending;
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingAction, setPendingAction] = useState<{
    business: BusinessApplicationRecord;
    action: BusinessActionType;
  } | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  const allRecords = applicationsQuery.data ?? [];
  const managedBusinesses = allRecords.filter(
    (r) => r.status === "APPROVED" || r.status === "SUSPENDED",
  );

  const filtered = managedBusinesses.filter((b) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      b.legalCompanyName.toLowerCase().includes(q) ||
      `${b.firstName} ${b.lastName}`.toLowerCase().includes(q) ||
      b.city.toLowerCase().includes(q) ||
      b.workEmail.toLowerCase().includes(q)
    );
  });

  async function handleConfirmAction(confirmName: string) {
    if (!pendingAction || isSaving) return;
    const { business, action } = pendingAction;
    try {
      if (action === "close") {
        await closeBusiness.mutateAsync({ id: business.id, confirmName });
      } else {
        await updateApproval.mutateAsync({ id: business.id, action });
      }
      setPendingAction(null);
      setFeedback({
        tone: "success",
        message:
          action === "close"
            ? `The account of ${business.legalCompanyName} is closed.`
            : action === "suspend"
              ? `${business.legalCompanyName} has been suspended.`
              : `${business.legalCompanyName} has been reactivated.`,
      });
    } catch (err) {
      setFeedback({
        tone: "error",
        message: getErrorMessage(err),
      });
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Businesses
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage active and suspended businesses on the platform.
        </p>
      </div>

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

      <div className="relative max-w-xs">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search businesses..."
          className="pl-9"
        />
      </div>

      {applicationsQuery.isLoading ? (
        <div className="space-y-3 rounded-2xl border border-border bg-card p-6">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 animate-pulse rounded-lg bg-muted/50"
            />
          ))}
        </div>
      ) : applicationsQuery.isError ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center rounded-2xl border border-danger/30 bg-danger-soft/40 p-8 text-center"
        >
          <AlertTriangle className="size-8 text-danger" />
          <p className="mt-3 text-sm font-semibold text-foreground">
            Failed to load businesses
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {getErrorMessage(applicationsQuery.error)}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void applicationsQuery.refetch()}
            className="mt-4"
          >
            <RotateCcw className="size-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-primary">
            <Building2 className="size-5" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-semibold text-foreground">
            {managedBusinesses.length === 0
              ? "No active or suspended businesses yet"
              : "No matching businesses"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {managedBusinesses.length === 0
              ? "Approved businesses will appear here once you approve them in the Approval Queue."
              : "Try adjusting your search query."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-xs">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3">Business</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Trade License</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((biz) => {
                const isSuspended = biz.status === "SUSPENDED";
                return (
                  <tr key={biz.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-foreground">
                        {biz.legalCompanyName}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {biz.workEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {biz.firstName} {biz.lastName}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3.5" aria-hidden="true" />
                        {biz.city || biz.country
                          ? [biz.city, biz.country].filter(Boolean).join(", ")
                          : "—"}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground">
                      {biz.tradeLicenseNumber || "Not provided"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          isSuspended
                            ? "bg-danger-soft text-danger"
                            : "bg-success-soft text-success",
                        )}
                      >
                        {biz.deletionDate
                          ? "Closed"
                          : isSuspended
                            ? "Suspended"
                            : "Active"}
                      </span>
                      {biz.deletionDate && (
                        <p className="mt-1 text-[11px] text-danger">
                          Data deleted from {formatDate(biz.deletionDate)}
                        </p>
                      )}
                    </td>
                    <td className="space-x-2 px-4 py-3 text-right whitespace-nowrap">
                      {isSuspended ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSaving}
                          onClick={() =>
                            setPendingAction({
                              business: biz,
                              action: "reactivate",
                            })
                          }
                          className="h-7 px-2.5 text-[11px] text-success hover:bg-success-soft"
                        >
                          Reactivate
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSaving}
                          onClick={() =>
                            setPendingAction({
                              business: biz,
                              action: "suspend",
                            })
                          }
                          className="h-7 px-2.5 text-[11px] text-danger hover:bg-danger-soft"
                        >
                          Suspend
                        </Button>
                      )}
                      {!biz.deletionDate && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isSaving}
                          onClick={() =>
                            setPendingAction({ business: biz, action: "close" })
                          }
                          className="h-7 px-2.5 text-[11px] text-danger hover:bg-danger-soft"
                        >
                          Close account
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

      {pendingAction && (
        <BusinessActionModal
          business={pendingAction.business}
          action={pendingAction.action}
          isPending={isSaving}
          onCancel={() => setPendingAction(null)}
          onConfirm={(name) => void handleConfirmAction(name)}
        />
      )}
    </div>
  );
}
