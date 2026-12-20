"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { ArrowDownUp } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ErrorState } from "@/components/feedback/ErrorState";
import {
  buildStockSeries,
  type StockRangeDays,
  type StockSeriesPoint,
} from "@/components/stock/buildStockSeries";
import { formatQuantity } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { StockMovement } from "@/types/inventory";

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

const RANGE_OPTIONS: { value: StockRangeDays; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

interface StockTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: StockSeriesPoint }>;
}

function StockTooltip({ active, payload }: StockTooltipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  const changePrefix = point.change > 0 ? "+" : "";
  const changeColor =
    point.change > 0
      ? "text-success"
      : point.change < 0
        ? "text-danger"
        : "text-muted-foreground";

  return (
    <div className="rounded-xl border border-border bg-popover px-3.5 py-2.5 text-xs text-popover-foreground shadow-lg">
      <p className="font-semibold text-foreground">{point.fullDate}</p>
      <p className="mt-1 text-muted-foreground">
        Total in stock:{" "}
        <span className="font-semibold tabular-nums text-foreground">
          {formatQuantity(point.total)} units
        </span>
      </p>
      <p className="mt-0.5 text-muted-foreground">
        Change that day:{" "}
        <span className={cn("font-semibold tabular-nums", changeColor)}>
          {changePrefix}
          {formatQuantity(point.change)}
        </span>
      </p>
    </div>
  );
}

export interface StockHistoryChartProps {
  movements: StockMovement[];
  branchId: string;
  branchName?: string | null;
  isMultiBranch?: boolean;
  isLoading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}

export function StockHistoryChart({
  movements,
  branchId,
  branchName = null,
  isMultiBranch = false,
  isLoading = false,
  error = null,
  onRetry,
}: StockHistoryChartProps) {
  const [rangeDays, setRangeDays] = useState<StockRangeDays>(30);
  const isClient = useIsClient();

  const series = useMemo(
    () => buildStockSeries(movements, rangeDays, branchId),
    [movements, rangeDays, branchId],
  );

  const summary = useMemo(() => {
    if (series.length === 0) return null;
    const first = series[0];
    const last = series[series.length - 1];
    const periodChange = series.reduce((sum, pt) => sum + pt.change, 0);

    let highest = first;
    let lowest = first;
    for (const pt of series) {
      if (pt.total > highest.total) highest = pt;
      if (pt.total < lowest.total) lowest = pt;
    }

    const direction =
      last.total > first.total
        ? "rose"
        : last.total < first.total
          ? "fell"
          : "stayed";

    const srText =
      direction === "stayed"
        ? `Stock stayed at ${formatQuantity(last.total)} units from ${first.label} to ${last.label}; highest ${formatQuantity(highest.total)} on ${highest.label}; lowest ${formatQuantity(lowest.total)} on ${lowest.label}.`
        : `Stock ${direction} from ${formatQuantity(first.total)} units on ${first.label} to ${formatQuantity(last.total)} units on ${last.label}; highest ${formatQuantity(highest.total)} on ${highest.label}; lowest ${formatQuantity(lowest.total)} on ${lowest.label}.`;

    return {
      currentTotal: last.total,
      periodChange,
      srText,
    };
  }, [series]);

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
        <div className="h-5 w-40 animate-pulse rounded bg-muted" />
        <div className="mt-2 h-4 w-64 animate-pulse rounded bg-muted" />
        <div className="mt-6 h-60 w-full animate-pulse rounded-xl bg-muted sm:h-80" />
      </section>
    );
  }

  if (error) {
    return <ErrorState description={error} onRetry={onRetry} />;
  }

  if (series.length === 0 || !summary) {
    return (
      <section className="rounded-2xl border border-border bg-card p-10 text-center shadow-xs">
        <ArrowDownUp className="mx-auto size-8 text-muted-foreground" />
        <h2 className="mt-3 text-base font-semibold text-foreground">
          Stock over time
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          No stock history yet. Add products with opening stock to see it here.
        </p>
      </section>
    );
  }

  const changePrefix = summary.periodChange > 0 ? "+" : "";
  const changeClass =
    summary.periodChange > 0
      ? "text-success"
      : summary.periodChange < 0
        ? "text-danger"
        : "text-muted-foreground";

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">
            Stock over time
          </h2>
          <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
            <span className="font-semibold text-foreground">
              {formatQuantity(summary.currentTotal)} units in stock
            </span>
            {isMultiBranch && branchName && (
              <span> &bull; {branchName}</span>
            )}
            <span> &bull; </span>
            <span className={cn("font-semibold", changeClass)}>
              {changePrefix}
              {formatQuantity(summary.periodChange)} units in the last{" "}
              {rangeDays} days
            </span>
          </p>
        </div>

        <div
          role="group"
          aria-label="Date range"
          className="inline-flex shrink-0 rounded-xl border border-border bg-muted/40 p-1"
        >
          {RANGE_OPTIONS.map((option) => {
            const active = rangeDays === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setRangeDays(option.value)}
                className={cn(
                  "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      <div
        role="img"
        aria-label="Stock over time chart"
        className="mt-6 h-60 w-full sm:h-80"
      >
        {isClient ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={series}
              margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="stockAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="var(--chart-1)"
                    stopOpacity={0.22}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--chart-1)"
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>

              <CartesianGrid
                stroke="var(--border)"
                strokeDasharray="3 3"
                vertical={false}
              />

              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                minTickGap={28}
                interval="preserveStartEnd"
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                dy={8}
              />

              <YAxis
                axisLine={false}
                tickLine={false}
                width={52}
                domain={
                  series.length === 1
                    ? [0, Math.max(10, summary.currentTotal * 2)]
                    : ["auto", "auto"]
                }
                tickFormatter={(val: number) => formatQuantity(val)}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />

              <Tooltip
                content={<StockTooltip />}
                cursor={{ stroke: "var(--border)", strokeDasharray: "3 3" }}
              />

              <Area
                type="monotone"
                dataKey="total"
                stroke="var(--chart-1)"
                strokeWidth={2.25}
                fill="url(#stockAreaGrad)"
                dot={
                  series.length === 1
                    ? {
                        r: 5,
                        fill: "var(--chart-1)",
                        stroke: "var(--card)",
                        strokeWidth: 2,
                      }
                    : false
                }
                activeDot={{
                  r: 5,
                  fill: "var(--chart-1)",
                  stroke: "var(--card)",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full w-full animate-pulse rounded-xl bg-muted" />
        )}
      </div>

      <p className="sr-only">{summary.srText}</p>
    </section>
  );
}

