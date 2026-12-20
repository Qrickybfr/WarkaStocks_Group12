import { StatCards } from "@/components/dashboard/StatCards";
import { WeeklyThroughputChart } from "@/components/dashboard/WeeklyThroughputChart";
import type { OwnerDashboardData } from "@/lib/temp-store/store-api";
import type { Location, Role } from "@/types/platform";

export function ExecutiveDashboard({
  data,
  branches = [],
  isMultiBranch = false,
  branchFilter = null,
  onBranchFilterChange,
}: {
  role?: Role;
  data?: OwnerDashboardData;
  branches?: Location[];
  isMultiBranch?: boolean;
  branchFilter?: string | null;
  onBranchFilterChange?: (branchId: string | null) => void;
}) {
  const summary = data ?? {
    businessName: "Your Business",
    policyStatus: "Verified Business",
    avgVerificationTime: "0 active SKUs",
    stockGrowth: "0 orders",
    stats: [],
    throughput: [],
    attentionItems: [],
    categories: [],
    recentOrders: [],
    byBranch: [],
  };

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
              {summary.businessName}
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isMultiBranch && (
            <select
              aria-label="Filter dashboard by branch"
              value={branchFilter ?? ""}
              onChange={(e) =>
                onBranchFilterChange?.(e.target.value || null)
              }
              className="h-9 rounded-lg border border-input bg-card px-3 text-xs font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All branches</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </select>
          )}

          <span className="inline-flex items-center gap-2 rounded-full border border-[#bce3ce] bg-success-soft px-3.5 py-1.5 text-xs font-semibold text-success">
            <span className="size-2 rounded-full bg-success" />
            <span>{summary.policyStatus}</span>
          </span>
        </div>
      </div>

      <StatCards stats={summary.stats} />

      <WeeklyThroughputChart
        data={summary.throughput}
        avgVerificationTime={summary.avgVerificationTime}
        stockGrowth={summary.stockGrowth}
      />

      {isMultiBranch && !branchFilter && summary.byBranch.length > 0 && (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <div className="border-b border-border px-5 py-3.5">
            <h2 className="text-sm font-semibold text-foreground">By branch</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs">
              <thead className="bg-muted/50 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-5 py-3">Branch</th>
                  <th className="px-4 py-3 text-right">Sales today</th>
                  <th className="px-4 py-3 text-right">Sales total</th>
                  <th className="px-4 py-3 text-right">Units in stock</th>
                  <th className="px-5 py-3 text-right">Low stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {summary.byBranch.map((row) => (
                  <tr key={row.branchId} className="hover:bg-muted/30">
                    <td className="px-5 py-3 font-medium text-foreground">
                      {row.branchName}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.salesToday}
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums">
                      {row.salesPeriod}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.unitsInStock}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">
                      {row.lowStockCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
