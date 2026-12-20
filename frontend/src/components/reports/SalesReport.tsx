"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { toCents } from "@/components/orders/cents";
import { downloadCsv, formatCsvMoney } from "@/components/reports/csv";
import {
  getPresetRange,
  ReportToolbar,
  type ReportDateRange,
} from "@/components/reports/ReportToolbar";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { getErrorMessage } from "@/lib/errors";
import { formatDate, formatMoney, formatQuantity } from "@/lib/formatters";

export interface SalesReportDailyRow {
  date: string;
  total: string;
  orders: number;
}

export interface SalesReportTopProduct {
  productId: string;
  name: string;
  sku: string;
  units: number;
  revenue: string;
}

export interface SalesReportData {
  summary: {
    totalSales: string;
    orderCount: number;
    averageOrder: string;
    unitsSold: number;
  };
  daily: SalesReportDailyRow[];
  topProducts: SalesReportTopProduct[];
}

export interface SalesReportProps {
  data?: SalesReportData | null;
  isMultiBranch?: boolean;
  branchName?: string | null;
  isLoading?: boolean;
  loadError?: unknown;
  onRetry?: () => void;
  onFiltersChange?: (filters: { from: string; to: string }) => void;
}

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function SalesReport({
  data = null,
  isMultiBranch = false,
  branchName = null,
  isLoading = false,
  loadError = null,
  onRetry,
  onFiltersChange,
}: SalesReportProps) {
  const isClient = useIsClient();
  const [dateRange, setDateRange] = useState<ReportDateRange>(() =>
    getPresetRange("30d"),
  );

  const chartData = useMemo(
    () =>
      (data?.daily ?? []).map((row) => ({
        ...row,
        numericTotal: toCents(row.total) / 100,
        label: formatDate(row.date),
      })),
    [data],
  );

  const highestDay = useMemo(() => {
    if (!data || data.daily.length === 0) return null;
    return data.daily.reduce((best, cur) =>
      toCents(cur.total) > toCents(best.total) ? cur : best,
    );
  }, [data]);

  const totalRevenueCents = useMemo(
    () => (data ? toCents(data.summary.totalSales) : 0),
    [data],
  );

  const rankedProducts = useMemo(
    () =>
      (data?.topProducts ?? []).map((product, index) => {
        const revCents = toCents(product.revenue);
        const share =
          totalRevenueCents > 0
            ? ((revCents * 100) / totalRevenueCents).toFixed(1)
            : "0.0";
        return {
          ...product,
          rank: index + 1,
          share,
        };
      }),
    [data, totalRevenueCents],
  );

  const hasData = Boolean(
    data &&
      (data.summary.orderCount > 0 ||
        data.daily.length > 0 ||
        data.topProducts.length > 0),
  );

  function handleDateRangeChange(next: ReportDateRange) {
    setDateRange(next);
    if (next.from && next.to && next.from <= next.to) {
      onFiltersChange?.(next);
    }
  }

  function handleExportCsv() {
    if (!data) return;
    const headers = isMultiBranch
      ? ["Rank", "Product", "SKU", "Branch", "Units", "Revenue (ETB)", "Share (%)"]
      : ["Rank", "Product", "SKU", "Units", "Revenue (ETB)", "Share (%)"];
    downloadCsv(
      `sales-report-${dateRange.from}-to-${dateRange.to}.csv`,
      headers,
      rankedProducts.map((row) =>
        isMultiBranch
          ? [
              row.rank,
              row.name,
              row.sku,
              branchName ?? "",
              row.units,
              formatCsvMoney(row.revenue),
              row.share,
            ]
          : [
              row.rank,
              row.name,
              row.sku,
              row.units,
              formatCsvMoney(row.revenue),
              row.share,
            ],
      ),
    );
  }

  function handleExportPdf() {
    // Server-generated PDF can replace browser print later.
    window.print();
  }

  const productColumns: Column<(typeof rankedProducts)[number]>[] = [
    {
      key: "rank",
      header: "#",
      render: (row) => <span className="font-medium">{row.rank}</span>,
    },
    {
      key: "name",
      header: "Product",
      render: (row) => <span className="font-medium">{row.name}</span>,
    },
    {
      key: "sku",
      header: "SKU",
      render: (row) => (
        <span className="font-mono text-xs text-muted-foreground">
          {row.sku}
        </span>
      ),
    },
    {
      key: "units",
      header: "Units",
      render: (row) => <span>{formatQuantity(row.units)}</span>,
    },
    {
      key: "revenue",
      header: "Revenue",
      render: (row) => (
        <span className="font-semibold">
          {formatMoney(row.revenue)} ({row.share}%)
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #report-print-area,
          #report-print-area * {
            visibility: visible;
          }
          #report-print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
        }
      `}</style>

      <ReportToolbar
        showDateRange
        dateRange={dateRange}
        onDateRangeChange={handleDateRangeChange}
        isLoading={isLoading}
        hasData={hasData}
        onExportCsv={handleExportCsv}
        onExportPdf={handleExportPdf}
      />

      {isLoading ? (
        <div className="space-y-4" role="status" aria-label="Loading sales report">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((card) => (
              <div key={card} className="h-24 animate-pulse rounded-xl bg-muted" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl bg-muted" />
          <div className="h-48 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : loadError ? (
        <ErrorState
          description={
            typeof loadError === "string"
              ? loadError
              : getErrorMessage(loadError)
          }
          onRetry={onRetry}
        />
      ) : !hasData || !data ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <EmptyState
            title="No sales in this period"
            description={`No sales recorded between ${dateRange.from} and ${dateRange.to}.`}
          />
        </div>
      ) : (
        <div id="report-print-area" className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Total sales</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {formatMoney(data.summary.totalSales)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Orders</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {formatQuantity(data.summary.orderCount)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Average order</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {formatMoney(data.summary.averageOrder)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Units sold</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {formatQuantity(data.summary.unitsSold)}
              </p>
            </div>
          </div>

          <section className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Sales per day
            </h2>

            <div className="mt-4 h-[240px] min-h-[220px] w-full">
              {isClient ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={chartData}
                    margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                  >
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={56}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    />
                    <Tooltip
                      formatter={(_value, _name, item) => {
                        const row = item.payload as SalesReportDailyRow;
                        return [
                          `${formatMoney(row.total)} (${formatQuantity(row.orders)} orders)`,
                          "Sales",
                        ];
                      }}
                      labelFormatter={(label) => String(label)}
                    />
                    <Bar
                      dataKey="numericTotal"
                      fill="var(--chart-1)"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full rounded-lg bg-muted/40" />
              )}
            </div>

            {highestDay && (
              <p className="sr-only">
                Highest day: {formatDate(highestDay.date)},{" "}
                {formatMoney(highestDay.total)}
              </p>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">
              Top products
            </h2>

            <div className="hidden md:block">
              <DataTable
                columns={productColumns}
                data={rankedProducts}
                getRowId={(row) => row.productId}
              />
            </div>

            <ul className="space-y-3 md:hidden">
              {rankedProducts.map((row) => (
                <li
                  key={row.productId}
                  className="rounded-xl border border-border bg-card p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">
                        #{row.rank} {row.name}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {row.sku}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-foreground">
                      {formatMoney(row.revenue)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{formatQuantity(row.units)} units</span>
                    <span>{row.share}% of revenue</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

