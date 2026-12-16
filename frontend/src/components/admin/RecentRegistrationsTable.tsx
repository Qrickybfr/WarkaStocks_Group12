"use client";

import { Eye, FolderOpen, Search } from "lucide-react";
import type {
  AdminRegistrationRecord,
  ApplicationStatus,
} from "@/components/admin/admin-dashboard-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const STATUS_FILTERS: { label: string; value: "ALL" | ApplicationStatus }[] = [
  { label: "All", value: "ALL" },
  { label: "Pending", value: "PENDING" },
  { label: "Approved", value: "APPROVED" },
  { label: "Suspended", value: "SUSPENDED" },
];

export function RecentRegistrationsTable({
  records,
  searchQuery,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
  onClearFilters,
  onReview,
}: {
  records: AdminRegistrationRecord[];
  searchQuery: string;
  statusFilter: "ALL" | ApplicationStatus;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: "ALL" | ApplicationStatus) => void;
  onClearFilters: () => void;
  onReview: (record: AdminRegistrationRecord) => void;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-[#eaecf0] bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#f2f4f7] px-4 py-4 sm:px-6">
        <div>
          <h2 className="text-sm font-semibold text-[#101828]">
            Recent Business Registrations
          </h2>
          <p className="mt-0.5 text-xs text-[#667085]">
            Operational overview of registered and pending businesses
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#98a2b3]"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search business or owner..."
              aria-label="Search recent business registrations"
              className="h-9 bg-[#f8f9fc] pl-8 text-xs"
            />
          </div>

          <div
            className="inline-flex flex-wrap rounded-lg border border-[#eaecf0] bg-[#f8f9fc] p-0.5"
            role="group"
            aria-label="Filter by application status"
          >
            {STATUS_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                onClick={() => onStatusFilterChange(filter.value)}
                className={cn(
                  "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors",
                  statusFilter === filter.value
                    ? "bg-card text-[#0d3b29] shadow-2xs"
                    : "text-[#667085] hover:text-[#101828]",
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <FolderOpen className="size-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-[#101828]">
            No business registrations found
          </h3>
          <p className="mt-1 max-w-sm text-xs text-[#667085]">
            {searchQuery || statusFilter !== "ALL"
              ? "No applications match your current search or status filter."
              : "New business registrations will appear here as soon as owners submit their applications."}
          </p>
          {(searchQuery || statusFilter !== "ALL") && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClearFilters}
              className="mt-4"
            >
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#f2f4f7] bg-[#f9fafb] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                <th className="px-5 py-3 sm:px-6">Business Name</th>
                <th className="px-4 py-3">Owner Name</th>
                <th className="px-4 py-3">Registration Date</th>
                <th className="px-4 py-3">Application Status</th>
                <th className="px-5 py-3 text-right sm:px-6">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f4f7] text-xs">
              {records.map((record) => (
                <tr key={record.id} className="hover:bg-[#f9fafb]/80">
                  <td className="px-5 py-3.5 sm:px-6">
                    <div className="font-semibold text-[#101828]">
                      {record.businessName}
                    </div>
                    <div className="text-[11px] text-[#98a2b3]">
                      {record.applicationCode} &bull; {record.sector}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-[#344054]">
                      {record.ownerName}
                    </div>
                    <div className="text-[11px] text-[#667085]">
                      {record.ownerEmail}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-[#475467]">
                    {record.registrationDate}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        record.status === "PENDING" &&
                          "bg-warning-soft text-warning",
                        record.status === "APPROVED" &&
                          "bg-success-soft text-success",
                        record.status === "SUSPENDED" &&
                          "bg-danger-soft text-danger",
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          record.status === "PENDING" && "bg-warning",
                          record.status === "APPROVED" && "bg-success",
                          record.status === "SUSPENDED" && "bg-danger",
                        )}
                      />
                      {record.status === "PENDING"
                        ? "Pending"
                        : record.status === "APPROVED"
                          ? "Approved"
                          : "Suspended"}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right sm:px-6">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onReview(record)}
                      className="h-8 gap-1.5 px-3 text-xs font-semibold"
                    >
                      <Eye className="size-3.5" />
                      <span>Review</span>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
