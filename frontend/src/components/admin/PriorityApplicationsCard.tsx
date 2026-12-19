import { ArrowRight, Building2, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { AdminRegistrationRecord } from "@/components/admin/admin-dashboard-data";
import { cn } from "@/lib/utils";

export function PriorityApplicationsCard({
  items,
  pendingCount,
  onReview,
}: {
  items: AdminRegistrationRecord[];
  pendingCount: number;
  onReview: (record: AdminRegistrationRecord) => void;
}) {
  return (
    <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#eaecf0] bg-card p-5 shadow-xs sm:p-6">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#101828]">
              Priority Applications
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Incoming business verification queue
            </p>
          </div>
          <Link
            href="/admin/approvals"
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-primary hover:underline"
          >
            <span>See All</span>
            <ChevronRight className="size-3.5" />
          </Link>
        </div>

        <ul className="mt-4 space-y-2.5">
          {items.slice(0, 4).map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onReview(item)}
                className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#f2f4f7] bg-[#f9fafb] px-3 py-2.5 text-left transition-colors hover:border-primary/25 hover:bg-secondary/35"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-card text-xs font-bold text-[#0d3b29] ring-1 ring-[#eaecf0]">
                    {item.initials}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#101828]">
                      {item.businessName}
                    </p>
                    <p className="truncate text-[11px] text-[#667085]">
                      {item.ownerName} &bull; {item.sector}
                    </p>
                  </div>
                </div>

                <span
                  className={cn(
                    "shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                    item.status === "PENDING" &&
                      "bg-warning-soft text-warning",
                    item.status === "APPROVED" &&
                      "bg-success-soft text-success",
                    item.status === "SUSPENDED" &&
                      "bg-danger-soft text-danger",
                  )}
                >
                  {item.status === "PENDING"
                    ? "Pending"
                    : item.status === "APPROVED"
                      ? "Approved"
                      : "Suspended"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 space-y-2 border-t border-[#f2f4f7] pt-4">
        <Link
          href="/admin/approvals"
          className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0d3b29] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-primary"
        >
          <span>Review Pending Applications ({pendingCount})</span>
          <ArrowRight className="size-3.5" />
        </Link>
        <Link
          href="/admin/businesses"
          className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-input bg-card px-4 text-xs font-semibold text-[#344054] transition-colors hover:bg-muted/60"
        >
          <Building2 className="size-3.5 text-primary" />
          <span>View All Businesses</span>
        </Link>
      </div>
    </section>
  );
}
