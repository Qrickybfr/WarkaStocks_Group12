"use client";

import { useState, useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ADMIN_TRENDS,
  type TrendPeriod,
} from "@/components/admin/admin-dashboard-data";
import { cn } from "@/lib/utils";

const PERIODS: TrendPeriod[] = ["1M", "3M", "6M", "1Y"];
const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function RegistrationsTrendChart({
  applications = [],
}: {
  applications?: { submittedAt: string }[];
}) {
  const [period, setPeriod] = useState<TrendPeriod>("6M");
  const isClient = useIsClient();
  const baseData = ADMIN_TRENDS[period];

  const data =
    applications.length > 0
      ? (() => {
          const monthMap = new Map<string, number>();
          for (const app of applications) {
            const dt = new Date(app.submittedAt);
            if (Number.isNaN(dt.getTime())) continue;
            const label = dt.toLocaleDateString("en-US", { month: "short" });
            monthMap.set(label, (monthMap.get(label) ?? 0) + 1);
          }
          return Array.from(monthMap.entries()).map(([label, approved]) => ({
            label,
            approved,
            prior: 0,
          }));
        })()
      : baseData;

  return (
    <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#eaecf0] bg-card p-5 shadow-xs sm:p-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#101828]">
              Registrations Over Time
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Monthly business verification and onboarding volume
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-3 text-[11px] font-medium text-[#475467]">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#0b5d3f]" />
                <span>Approved</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-[#98a2b3]" />
                <span>Prior Year</span>
              </span>
            </div>

            <div
              className="inline-flex rounded-lg border border-[#eaecf0] bg-[#f8f9fc] p-0.5"
              role="group"
              aria-label="Chart time period"
            >
              {PERIODS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setPeriod(item)}
                  className={cn(
                    "cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    period === item
                      ? "bg-card text-[#0d3b29] shadow-2xs"
                      : "text-[#667085] hover:text-[#101828]",
                  )}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 h-[220px] w-full">
          {isClient ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data}
                margin={{ top: 10, right: 10, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="warkaAdminApproved"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop offset="5%" stopColor="#0b5d3f" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0b5d3f" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#f2f4f7"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#98a2b3", fontSize: 11 }}
                  dy={6}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#98a2b3", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: "10px",
                    border: "1px solid #eaecf0",
                    backgroundColor: "#ffffff",
                    boxShadow: "0 8px 20px rgba(16, 35, 26, 0.08)",
                    fontSize: "12px",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="prior"
                  name="Prior Year"
                  stroke="#98a2b3"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  fill="transparent"
                />
                <Area
                  type="monotone"
                  dataKey="approved"
                  name="Approved Businesses"
                  stroke="#0b5d3f"
                  strokeWidth={2.5}
                  fill="url(#warkaAdminApproved)"
                  activeDot={{ r: 5, fill: "#0b5d3f", stroke: "#ffffff", strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full w-full rounded-xl bg-[#f8f9fc]" />
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#f2f4f7] pt-4 text-xs text-[#667085]">
        <span className="inline-flex items-center gap-2">
          <span className="size-2 rounded-full bg-success" />
          <span>99.4% KYB SLA Compliance maintained across regions</span>
        </span>
        <span className="font-semibold text-[#101828]">Avg 1.4d / 2.0d</span>
      </div>
    </section>
  );
}
