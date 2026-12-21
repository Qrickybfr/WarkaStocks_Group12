"use client";

import { useSyncExternalStore } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import type {
  BusinessReportBranchRow,
  BusinessReportData,
  BusinessReportDays,
} from "@/components/reports/buildBusinessReport";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/errors";
import { formatMoney, formatQuantity } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Location } from "@/types/platform";

export interface BusinessReportViewProps {
  data?: BusinessReportData | null;
  days: BusinessReportDays;
  onDaysChange: (days: BusinessReportDays) => void;
  branches?: Location[];
  isMultiBranch?: boolean;
  selectedBranchId?: string | null;
  onBranchChange?: (branchId: string | null) => void;
  isLoading?: boolean;
  loadError?: unknown;
  onRetry?: () => void;
}

const PERIOD_OPTIONS: Array<{ value: BusinessReportDays; label: string }> = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
];

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function formatAxisEtb(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `ETB ${(value / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `ETB ${Math.round(value / 1_000)}k`;
  }
  return `ETB ${Math.round(value)}`;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    color?: string;
    payload?: {
      fullDate: string;
      salesFormatted: string;
      purchasesFormatted: string;
    };
  }>;
}

function BusinessChartTooltip({ active, payload }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-sm">
      <p className="mb-1.5 font-medium text-foreground">{point.fullDate}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--chart-1)" }}
            />
            Sales
          </span>
          <span className="font-medium tabular-nums text-foreground">
            {formatMoney(point.salesFormatted)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: "var(--chart-4)" }}
            />
            Purchases
          </span>
          <span className="font-medium tabular-nums text-foreground">
            {formatMoney(point.purchasesFormatted)}
          </span>
        </div>
      </div>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "warning";
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p
        className={cn(
          "mt-1.5 text-xl font-semibold tabular-nums",
          tone === "warning" ? "text-warning" : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function BranchTableRow({
  row,
  isTotal = false,
}: {
  row: BusinessReportBranchRow;
  isTotal?: boolean;
}) {
  return (
    <tr
      className={cn(
        "border-b border-border last:border-b-0",
        isTotal
          ? "bg-muted/40 font-semibold text-foreground"
          : "hover:bg-muted/20",
      )}
    >
      <td className="px-4 py-3 whitespace-nowrap">{row.branchName}</td>
      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
        {formatQuantity(row.orders)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
        {formatMoney(row.sales)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
        {formatMoney(row.purchasesReceived)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
        {formatQuantity(row.unitsInStock)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
        {formatMoney(row.stockValue)}
      </td>
      <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
        {formatQuantity(row.lowOrOutCount)}
      </td>
    </tr>
  );
}

export function BusinessReportView({
  data = null,
  days,
  onDaysChange,
  branches = [],
  isMultiBranch = false,
  selectedBranchId = null,
  onBranchChange,
  isLoading = false,
  loadError = null,
  onRetry,
}: BusinessReportViewProps) {
  const isClient = useIsClient();

  if (loadError) {
    return (
      <ErrorState
        description={getErrorMessage(loadError)}
        onRetry={onRetry}
      />
    );
  }

  if (isLoading || !data) {
    return <LoadingState message="Loading business report..." />;
  }

  const branchOptions = [
    { value: "", label: "All branches" },
    ...branches.map((branch) => ({
      value: branch.id,
      label: branch.name,
    })),
  ];

  const showTotalRow = isMultiBranch && data.rows.length > 1;

  return (
    <div className="space-y-6">
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Report period"
          className="inline-flex rounded-lg border border-border bg-card p-1"
        >
          {PERIOD_OPTIONS.map((option) => {
            const active = days === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => onDaysChange(option.value)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {isMultiBranch && (
          <div className="w-full sm:w-56">
            <Select
              aria-label="Filter by branch"
              value={selectedBranchId ?? ""}
              onValueChange={(value) =>
                onBranchChange?.(value ? value : null)
              }
              options={branchOptions}
            />
          </div>
        )}
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <SummaryCard
          label="Total sales"
          value={formatMoney(data.summary.totalSales)}
        />
        <SummaryCard
          label="Orders"
          value={formatQuantity(data.summary.orderCount)}
        />
        <SummaryCard
          label="Purchases received"
          value={formatMoney(data.summary.purchasesReceived)}
        />
        <SummaryCard
          label="Stock value at cost"
          value={formatMoney(data.summary.stockValueAtCost)}
        />
        <SummaryCard
          label="Units in stock"
          value={formatQuantity(data.summary.unitsInStock)}
        />
        <SummaryCard
          label="Low or out of stock"
          value={formatQuantity(data.summary.lowOrOutCount)}
          tone={data.summary.lowOrOutCount > 0 ? "warning" : "default"}
        />
      </div>

      {/* Sales and Purchases line graph */}
      <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-foreground">
            Sales and purchases over time
          </h2>
          <p className="text-xs text-muted-foreground">
            Daily sales orders and received purchase orders over the last {days}{" "}
            days
          </p>
        </div>

        {!data.hasActivity ? (
          <EmptyState
            title="No activity in this period"
            description="Sales and received purchase orders will appear here once recorded."
          />
        ) : (
          <div className="h-72 w-full">
            <p className="sr-only">
              Sales total {formatMoney(data.summary.totalSales)} and purchases
              received {formatMoney(data.summary.purchasesReceived)} over the
              last {days} days.
            </p>
            {isClient ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={data.daily}
                  margin={{ top: 8, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="var(--border)"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={20}
                  />
                  <YAxis
                    tickFormatter={formatAxisEtb}
                    tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    width={78}
                  />
                  <Tooltip content={<BusinessChartTooltip />} />
                  <Legend
                    wrapperStyle={{ fontSize: 12 }}
                    iconType="circle"
                  />
                  <Line
                    type="monotone"
                    dataKey="sales"
                    name="Sales"
                    stroke="var(--chart-1)"
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="purchases"
                    name="Purchases"
                    stroke="var(--chart-4)"
                    strokeWidth={2.5}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full w-full animate-pulse rounded-lg bg-muted/40" />
            )}
          </div>
        )}
      </section>

      {/* Summary table */}
      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border px-4 py-3 sm:px-5">
          <h2 className="text-base font-semibold text-foreground">
            {isMultiBranch ? "Branch summary" : "Store summary"}
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-xs font-medium text-muted-foreground">
                <th className="px-4 py-3 whitespace-nowrap">Branch</th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Orders
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Sales
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Purchases received
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Units in stock
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Stock value
                </th>
                <th className="px-4 py-3 text-right whitespace-nowrap">
                  Low or out of stock
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <BranchTableRow key={row.locationId} row={row} />
              ))}
              {showTotalRow && (
                <BranchTableRow row={data.total} isTotal />
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

