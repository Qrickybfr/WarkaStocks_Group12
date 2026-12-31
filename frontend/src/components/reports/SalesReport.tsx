"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { toCents } from "@/components/orders/cents";
import {
  downloadBackendCsv,
} from "@/components/reports/csv";
import {
  getPresetRange,
  ReportToolbar,
  type ReportDateRange,
} from "@/components/reports/ReportToolbar";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { getErrorMessage } from "@/lib/errors";
import { formatDate, formatMoney, formatQuantity } from "@/lib/formatters";
import type { Location } from "@/types/platform";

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

export interface SalesReportOrderRow {
  orderId: string;
  orderNo: string;
  customerName: string;
  customerPhone?: string | null;
  branchName?: string | null;
  soldBy?: string;
  date: string;
  units: number;
  total: string;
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
  orders?: SalesReportOrderRow[];
  byBranch?: SalesReportBranchRow[];
}

export interface SalesReportBranchRow {
  locationId: string | null;
  branchName: string;
  orders: number;
  total: string;
}

export interface SalesReportProps {
  data?: SalesReportData | null;
  isMultiBranch?: boolean;
  locations?: Location[];
  defaultLocationId?: string;
  isLoading?: boolean;
  loadError?: unknown;
  onRetry?: () => void;
  onFiltersChange?: (filters: {
    from?: string;
    to?: string;
    locationId?: string;
  }) => void;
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
  locations = [],
  defaultLocationId = "",
  isLoading = false,
  loadError = null,
  onRetry,
  onFiltersChange,
}: SalesReportProps) {
  const isClient = useIsClient();
  const [dateRange, setDateRange] = useState<ReportDateRange>(() =>
    getPresetRange("30d"),
  );

  const [locationOverride, setLocationOverride] = useState<string | null>(null);
  const locationId = isMultiBranch ? (locationOverride ?? defaultLocationId) : "";
  const branchName = locationId
    ? locations.find((l) => l.id === locationId)?.name
    : "All branches";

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

  async function handleExportCsv() {
    if (!data) return;
    const params = new URLSearchParams();
    if (dateRange.from) params.set("from", dateRange.from);
    if (dateRange.to) params.set("to", dateRange.to);
    if (locationId) params.set("locationId", locationId);
    await downloadBackendCsv(
      `/reports/sales.csv?${params.toString()}`,
      `sales-report-${dateRange.from}-to-${dateRange.to}.csv`,
    );
  }

  function handleExportPdf() {
    // Server-generated PDF can replace browser print later.
    window.print();
  }

  const branchColumns: Column<SalesReportBranchRow>[] = [
    {
      key: "branchName",
      header: "Branch",
      render: (row) => <span className="font-medium">{row.branchName}</span>,
    },
    { key: "orders", header: "Orders", render: (row) => formatQuantity(row.orders) },
    {
      key: "total",
      header: "Sales",
      render: (row) => (
        <span className="font-semibold">{formatMoney(row.total)}</span>
      ),
    },
  ];

  const orderColumns: Column<SalesReportOrderRow>[] = [
    {
      key: "orderNo",
      header: "Order",
      render: (row) => (
        <Link
          href={`/orders/${row.orderId}`}
          className="font-medium text-primary hover:underline"
        >
          {row.orderNo}
        </Link>
      ),
    },
    { key: "date", header: "Date", render: (row) => formatDate(row.date) },
    { key: "customerName", header: "Customer" },
    {
      key: "customerPhone",
      header: "Phone",
      render: (row) => row.customerPhone ?? "—",
    },
    ...(isMultiBranch
      ? [
          {
            key: "branchName" as const,
            header: "Branch",
            render: (row: SalesReportOrderRow) => row.branchName ?? "—",
          },
        ]
      : []),
    { key: "soldBy", header: "Sold by", render: (row) => row.soldBy ?? "—" },
    { key: "units", header: "Units", render: (row) => formatQuantity(row.units) },
    {
      key: "total",
      header: "Total",
      render: (row) => (
        <span className="font-semibold">{formatMoney(row.total)}</span>
      ),
    },
  ];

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
        showLocationFilter={isMultiBranch}
        locations={locations}
        locationId={locationId}
        onLocationChange={(next) => {
          setLocationOverride(next);
          onFiltersChange?.({ locationId: next });
        }}
        dateRange={dateRange}
        onDateRangeChange={handleDateRangeChange}
        isLoading={isLoading}
        hasData={hasData}
        onExportCsv={() => void handleExportCsv()}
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
        <div id="report-print-area">
          <div className="space-y-5 print:hidden">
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
                  <AreaChart
                    data={chartData}
                    margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="salesDailyGrad"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="5%"
                          stopColor="var(--chart-1)"
                          stopOpacity={0.18}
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
                      padding={{ left: 16, right: 16 }}
                      minTickGap={24}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      dy={8}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={56}
                      tickFormatter={(val: number) => formatQuantity(val)}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                    />
                    <Tooltip
                      cursor={{
                        stroke: "var(--border)",
                        strokeDasharray: "3 3",
                      }}
                      contentStyle={{
                        backgroundColor: "var(--foreground)",
                        color: "var(--background)",
                        borderRadius: "10px",
                        border: "none",
                        boxShadow: "0 8px 24px rgba(16, 35, 26, 0.18)",
                        fontSize: "12px",
                      }}
                      itemStyle={{ color: "var(--background)" }}
                      labelStyle={{
                        color: "var(--background)",
                        fontWeight: 600,
                      }}
                      formatter={(_value, _name, item) => {
                        const row = item.payload as SalesReportDailyRow;
                        return [
                          `${formatMoney(row.total)} (${formatQuantity(row.orders)} orders)`,
                          "Sales",
                        ];
                      }}
                      labelFormatter={(label) => String(label)}
                    />
                    <Area
                      type="monotone"
                      dataKey="numericTotal"
                      stroke="var(--chart-1)"
                      strokeWidth={2.5}
                      fill="url(#salesDailyGrad)"
                      dot={{
                        r: 4.5,
                        fill: "var(--card)",
                        stroke: "var(--chart-1)",
                        strokeWidth: 2.5,
                      }}
                      activeDot={{
                        r: 6,
                        fill: "var(--chart-1)",
                        stroke: "var(--card)",
                        strokeWidth: 2,
                      }}
                    />
                  </AreaChart>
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

          {isMultiBranch && !locationId && (data.byBranch?.length ?? 0) > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">
                Sales by branch
              </h2>
              <DataTable
                columns={branchColumns}
                data={data.byBranch ?? []}
                getRowId={(row) => row.locationId ?? row.branchName}
              />
            </section>
          )}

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

          {data.orders && data.orders.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">Orders</h2>
              <DataTable
                columns={orderColumns}
                data={data.orders}
                getRowId={(row) => row.orderId}
              />
            </section>
          )}
          </div>

          <div className="hidden space-y-5 text-sm print:block">
            <header className="flex items-start justify-between border-b-2 border-foreground/20 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Warka Stocks
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight">
                  Sales Summary Report
                </h1>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <p>
                  Period: {dateRange.from} to {dateRange.to}
                </p>
                {isMultiBranch && branchName && (
                  <p className="mt-0.5">Branch: {branchName}</p>
                )}
              </div>
            </header>

            <section className="rounded-lg border border-border p-4">
              <div className="grid grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Orders</span>
                  <span className="font-semibold tabular-nums">
                    {formatQuantity(data.summary.orderCount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Units Sold</span>
                  <span className="font-semibold tabular-nums">
                    {formatQuantity(data.summary.unitsSold)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Average Order</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(data.summary.averageOrder)}
                  </span>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-dashed border-border pt-2.5 text-sm font-bold">
                <span>Total Sales</span>
                <span className="tabular-nums">
                  {formatMoney(data.summary.totalSales)}
                </span>
              </div>
            </section>

            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-foreground/20 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3 font-semibold">#</th>
                  <th className="py-2 pr-3 font-semibold">Product</th>
                  <th className="py-2 pr-3 font-semibold">SKU</th>
                  <th className="py-2 pr-3 text-right font-semibold">Units</th>
                  <th className="py-2 pr-3 text-right font-semibold">Share</th>
                  <th className="py-2 text-right font-semibold">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rankedProducts.map((row) => (
                  <tr key={row.productId}>
                    <td className="py-2 pr-3 text-muted-foreground">
                      {row.rank}
                    </td>
                    <td className="py-2 pr-3 font-medium">{row.name}</td>
                    <td className="py-2 pr-3 text-muted-foreground">
                      {row.sku}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatQuantity(row.units)}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">
                      {row.share}%
                    </td>
                    <td className="py-2 text-right font-medium tabular-nums">
                      {formatMoney(row.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {data.orders && data.orders.length > 0 && (
              <div className="space-y-2 pt-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Sales by Customer
                </h2>
                {data.summary.orderCount > data.orders.length && (
                  <p className="text-xs text-muted-foreground">
                    Showing the latest {formatQuantity(data.orders.length)} of{" "}
                    {formatQuantity(data.summary.orderCount)} orders. Export CSV
                    to download all orders.
                  </p>
                )}
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b-2 border-foreground/20 text-[11px] uppercase tracking-wider text-muted-foreground">
                      <th className="py-2 pr-3 font-semibold">Order #</th>
                      <th className="py-2 pr-3 font-semibold">Date</th>
                      <th className="py-2 pr-3 font-semibold">Buyer / Customer</th>
                      <th className="py-2 pr-3 font-semibold">Phone</th>
                      <th className="py-2 pr-3 font-semibold">Branch</th>
                      <th className="py-2 pr-3 font-semibold">Sold by</th>
                      <th className="py-2 pr-3 text-right font-semibold">Units</th>
                      <th className="py-2 text-right font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.orders.map((order) => (
                      <tr key={order.orderId}>
                        <td className="py-2 pr-3 font-medium">
                          {order.orderNo}
                        </td>
                        <td className="py-2 pr-3 text-muted-foreground">
                          {formatDate(order.date)}
                        </td>
                        <td className="py-2 pr-3 font-medium">
                          {order.customerName}
                        </td>
                        <td className="py-2 pr-3">{order.customerPhone ?? "—"}</td>
                        <td className="py-2 pr-3">{order.branchName ?? "—"}</td>
                        <td className="py-2 pr-3">{order.soldBy ?? "—"}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {formatQuantity(order.units)}
                        </td>
                        <td className="py-2 text-right font-medium tabular-nums">
                          {formatMoney(order.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <footer className="border-t border-dashed border-border pt-3 text-center text-[11px] text-muted-foreground">
              Generated by Warka Stocks &bull; {dateRange.from} to {dateRange.to}
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}

