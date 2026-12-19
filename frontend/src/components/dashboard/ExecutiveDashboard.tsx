import { AttentionNeededCard } from "@/components/dashboard/AttentionNeededCard";
import { RecentOrdersTable } from "@/components/dashboard/RecentOrdersTable";
import { StatCards } from "@/components/dashboard/StatCards";
import { WeeklyThroughputChart } from "@/components/dashboard/WeeklyThroughputChart";
import {
  ATTENTION_ITEMS,
  CATEGORY_MIX,
  DASHBOARD_STATS,
  EXECUTIVE_SUMMARY,
  RECENT_ORDERS,
  WEEKLY_THROUGHPUT,
} from "@/components/dashboard/dashboard-data";

import type { Role } from "@/types/platform";

export function ExecutiveDashboard({ role }: { role: Role }) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#101828]">
            Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-[#667085] sm:text-sm">
            Real-time inventory intelligence for{" "}
            <strong className="font-semibold text-[#344054]">
              {EXECUTIVE_SUMMARY.businessName}
            </strong>
          </p>
        </div>

        <span className="inline-flex items-center gap-2 rounded-full border border-[#bce3ce] bg-success-soft px-3.5 py-1.5 text-xs font-semibold text-success">
          <span className="size-2 rounded-full bg-success" />
          <span>{EXECUTIVE_SUMMARY.policyStatus}</span>
        </span>
      </div>

      <StatCards stats={DASHBOARD_STATS} />

      <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <WeeklyThroughputChart
          data={WEEKLY_THROUGHPUT}
          avgVerificationTime={EXECUTIVE_SUMMARY.avgVerificationTime}
          stockGrowth={EXECUTIVE_SUMMARY.stockGrowth}
        />
        <AttentionNeededCard
          role={role}
          items={ATTENTION_ITEMS}
          categories={CATEGORY_MIX}
        />
      </div>

      <RecentOrdersTable orders={RECENT_ORDERS} />
    </div>
  );
}
