"use client";

import { useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function formatDateLabel(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[1]}/${parts[2]}`;
}

export function RegistrationsTrendChart({
  registrationsByDay = [],
}: {
  registrationsByDay?: Array<{ date: string; count: number }>;
}) {
  const isClient = useIsClient();

  const data = registrationsByDay.map((row) => ({
    label: formatDateLabel(row.date),
    registrations: row.count,
  }));

  return (
    <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#eaecf0] bg-card p-5 shadow-xs sm:p-6">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#101828]">
              Registrations Over Time
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Daily business registrations (last 30 days)
            </p>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-medium text-[#475467]">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[#0b5d3f]" />
              <span>Registrations</span>
            </span>
          </div>
        </div>

        <div className="mt-5 h-[220px] w-full">
          {!isClient ? (
            <div className="h-full w-full rounded-xl bg-[#f8f9fc]" />
          ) : data.length === 0 ? (
            <div className="flex h-full w-full items-center justify-center rounded-xl border border-dashed border-[#eaecf0] bg-[#f8f9fc] text-xs text-[#667085]">
              No registration activity recorded in the last 30 days.
            </div>
          ) : (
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
                  allowDecimals={false}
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
                  dataKey="registrations"
                  name="Registrations"
                  stroke="#0b5d3f"
                  strokeWidth={2.5}
                  fill="url(#warkaAdminApproved)"
                  activeDot={{
                    r: 5,
                    fill: "#0b5d3f",
                    stroke: "#ffffff",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </section>
  );
}
