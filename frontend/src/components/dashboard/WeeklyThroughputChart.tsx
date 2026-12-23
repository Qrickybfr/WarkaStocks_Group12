"use client";

import { useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import type { ThroughputPoint } from "@/components/dashboard/dashboard-data";

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function WeeklyThroughputChart({
  data,
}: {
  data: ThroughputPoint[];
}) {
  const isClient = useIsClient();

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-[#eaecf0] bg-card p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#101828]">
            Weekly Throughput
          </h2>
          <p className="mt-0.5 text-xs text-[#667085]">
            Inbound restocking vs outbound dispatches
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-medium text-[#475467]">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-[#0b4b33]" />
            <span>Inbound</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-[3px] bg-[#e2e8f0]" />
            <span>Outbound</span>
          </span>
        </div>
      </div>

      <div className="mt-6 h-[220px] w-full">
        {isClient ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 10, right: 8, left: 8, bottom: 0 }}
              barGap={4}
            >
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "#98a2b3", fontSize: 11 }}
                dy={8}
              />
              <Tooltip
                cursor={{ fill: "rgba(11, 93, 63, 0.05)" }}
                contentStyle={{
                  borderRadius: "10px",
                  border: "1px solid #eaecf0",
                  boxShadow: "0 8px 20px rgba(16, 35, 26, 0.08)",
                  fontSize: "12px",
                }}
              />
              <Bar
                dataKey="inbound"
                name="Inbound"
                fill="#0b4b33"
                radius={[6, 6, 0, 0]}
                barSize={10}
              />
              <Bar
                dataKey="outbound"
                name="Outbound"
                fill="#e2e8f0"
                radius={[6, 6, 0, 0]}
                barSize={10}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full rounded-xl bg-[#f8f9fc]" />
        )}
      </div>
    </section>
  );
}
