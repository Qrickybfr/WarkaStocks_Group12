"use client";

import { Search } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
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
import { fromCents, toCents } from "@/components/orders/cents";
import {
  downloadBackendCsv,
  downloadCsv,
  formatCsvMoney,
} from "@/components/reports/csv";
import { useMockArea } from "@/lib/api/flags";
import {
  getAddisDateString,
  ReportToolbar,
} from "@/components/reports/ReportToolbar";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Pagination } from "@/components/tables/Pagination";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/errors";
import { formatMoney, formatQuantity } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Location } from "@/types/platform";

export interface StockReportLocationRow {
  locationId: string;
  locationName: string;
  units: number;
}

export interface StockReportRow {
  productId: string;
  name: string;
  sku: string;
  locationName: string;
  quantity: number;
  reorderPoint: number;
  costPrice: string;
}

export interface StockReportData {
  summary: {
    productCount: number;
    totalUnits: number;
    lowStockCount: number;
    outOfStockCount: number;
    stockValueAtCost: string;
  };
  byLocation: StockReportLocationRow[];
  rows: StockReportRow[];
}

export interface StockReportProps {
  data?: StockReportData | null;
  locations?: Location[];
  isMultiBranch?: boolean;
  defaultLocationId?: string;
  isLoading?: boolean;
  loadError?: unknown;
  onRetry?: () => void;
  onFiltersChange?: (filters: { locationId: string }) => void;
}

const PAGE_SIZE = 20;
const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function getStockStatus(quantity: number, reorderPoint: number) {
  if (quantity <= 0) {
    return { label: "Out", className: "bg-danger-soft text-danger" };
  }
  if (quantity <= reorderPoint) {
    return { label: "Low", className: "bg-warning-soft text-warning" };
  }
  return { label: "OK", className: "bg-success-soft text-success" };
}

export function StockReport({
  data = null,
  locations = [],
  isMultiBranch = false,
  defaultLocationId = "",
  isLoading = false,
  loadError = null,
  onRetry,
  onFiltersChange,
}: StockReportProps) {
  const isClient = useIsClient();
  const isMockReports = useMockArea("REPORTS");
  const [locationIdOverride, setLocationId] = useState<string | null>(null);
  const locationId = isMultiBranch
    ? (locationIdOverride ?? defaultLocationId)
    : "";
  const [lowOrOutOnly, setLowOrOutOnly] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchText.trim().toLowerCase());
      setPage(1);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchText]);

  const selectedLocationName = useMemo(() => {
    if (!locationId) return "";
    return locations.find((loc) => loc.id === locationId)?.name ?? "";
  }, [locationId, locations]);

  const filteredRows = useMemo(() => {
    return (data?.rows ?? []).filter((row) => {
      if (selectedLocationName && row.locationName !== selectedLocationName) {
        return false;
      }
      if (lowOrOutOnly && row.quantity > row.reorderPoint) {
        return false;
      }
      if (debouncedQuery) {
        const matches =
          row.name.toLowerCase().includes(debouncedQuery) ||
          row.sku.toLowerCase().includes(debouncedQuery);
        if (!matches) return false;
      }
      return true;
    });
  }, [data, selectedLocationName, lowOrOutOnly, debouncedQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const highestLocation = useMemo(() => {
    if (!data || data.byLocation.length === 0) return null;
    return data.byLocation.reduce((best, cur) =>
      cur.units > best.units ? cur : best,
    );
  }, [data]);

  const hasData = Boolean(
    data &&
      (data.summary.productCount > 0 ||
        data.byLocation.length > 0 ||
        data.rows.length > 0),
  );

  async function handleExportCsv() {
    const today = getAddisDateString(0);
    if (!isMockReports) {
      const params = new URLSearchParams();
      if (locationId) params.set("locationId", locationId);
      const qs = params.toString();
      await downloadBackendCsv(
        `/reports/stock.csv${qs ? `?${qs}` : ""}`,
        `stock-report-${today}.csv`,
      );
      return;
    }
    const headers = isMultiBranch
      ? [
          "Product",
          "SKU",
          "Branch",
          "Quantity",
          "Reorder Point",
          "Stock Value (ETB)",
          "Status",
        ]
      : [
          "Product",
          "SKU",
          "Quantity",
          "Reorder Point",
          "Stock Value (ETB)",
          "Status",
        ];
    downloadCsv(
      `stock-report-${today}.csv`,
      headers,
      filteredRows.map((row) => {
        const valueStr = fromCents(toCents(row.costPrice) * row.quantity);
        const status = getStockStatus(row.quantity, row.reorderPoint);
        return isMultiBranch
          ? [
              row.name,
              row.sku,
              row.locationName,
              row.quantity,
              row.reorderPoint,
              formatCsvMoney(valueStr),
              status.label,
            ]
          : [
              row.name,
              row.sku,
              row.quantity,
              row.reorderPoint,
              formatCsvMoney(valueStr),
              status.label,
            ];
      }),
    );
  }

  function handleExportPdf() {
    // Server-generated PDF can replace browser print later.
    window.print();
  }

  const columns: Column<StockReportRow>[] = [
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
    ...(isMultiBranch
      ? [
          {
            key: "locationName" as const,
            header: "Branch",
          },
        ]
      : []),
    {
      key: "quantity",
      header: "Quantity",
      render: (row) => <span>{formatQuantity(row.quantity)}</span>,
    },
    {
      key: "reorderPoint",
      header: "Reorder point",
      render: (row) => <span>{formatQuantity(row.reorderPoint)}</span>,
    },
    {
      key: "costPrice",
      header: "Stock value",
      render: (row) => {
        const val = fromCents(toCents(row.costPrice) * row.quantity);
        return <span className="font-semibold">{formatMoney(val)}</span>;
      },
    },
    {
      key: "productId",
      header: "Status",
      render: (row) => {
        const status = getStockStatus(row.quantity, row.reorderPoint);
        return (
          <span
            className={cn(
              "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
              status.className,
            )}
          >
            {status.label}
          </span>
        );
      },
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
        showLocationFilter={isMultiBranch}
        locations={locations}
        locationId={locationId}
        onLocationChange={(nextLoc) => {
          setLocationId(nextLoc);
          setPage(1);
          onFiltersChange?.({ locationId: nextLoc });
        }}
        isLoading={isLoading}
        hasData={hasData}
        onExportCsv={() => void handleExportCsv()}
        onExportPdf={handleExportPdf}
      />

      {isLoading ? (
        <div className="space-y-4" role="status" aria-label="Loading stock report">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((card) => (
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
            title="No stock data yet"
            description="Stock levels and valuation will appear once products are added."
          />
        </div>
      ) : (
        <div id="report-print-area">
          <div className="space-y-5 print:hidden">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Products</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {formatQuantity(data.summary.productCount)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Total units</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {formatQuantity(data.summary.totalUnits)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Low stock</p>
              <p className="mt-1 text-2xl font-bold text-warning">
                {formatQuantity(data.summary.lowStockCount)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Out of stock</p>
              <p className="mt-1 text-2xl font-bold text-danger">
                {formatQuantity(data.summary.outOfStockCount)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
              <p className="text-xs text-muted-foreground">Stock value</p>
              <p className="mt-1 text-2xl font-bold text-foreground">
                {formatMoney(data.summary.stockValueAtCost)}
              </p>
            </div>
          </div>

          <section className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Units per location
            </h2>

            <div className="mt-4 h-[240px] min-h-[220px] w-full">
              {isClient ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.byLocation}
                    margin={{ top: 12, right: 16, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient
                        id="stockLocationGrad"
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
                      dataKey="locationName"
                      axisLine={false}
                      tickLine={false}
                      padding={{ left: 16, right: 16 }}
                      tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                      dy={8}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      width={48}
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
                      formatter={(value) => [
                        `${formatQuantity(Number(value))} units`,
                        "Stock",
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="units"
                      stroke="var(--chart-1)"
                      strokeWidth={2.5}
                      fill="url(#stockLocationGrad)"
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

            {highestLocation && (
              <p className="sr-only">
                Highest location: {highestLocation.locationName},{" "}
                {formatQuantity(highestLocation.units)} units
              </p>
            )}
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search product or SKU..."
                  aria-label="Search stock report by product or SKU"
                  className="pl-9"
                />
              </div>

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={lowOrOutOnly}
                  onChange={(e) => {
                    setLowOrOutOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="size-4 accent-primary"
                />
                <span>Low or out of stock only</span>
              </label>
            </div>

            {pagedRows.length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-6">
                <EmptyState
                  title="No matching stock rows"
                  description="Try adjusting your search or filter settings."
                />
              </div>
            ) : (
              <>
                <div className="hidden md:block">
                  <DataTable
                    columns={columns}
                    data={pagedRows}
                    getRowId={(row) => `${row.productId}-${row.locationName}`}
                  />
                </div>

                <ul className="space-y-3 md:hidden">
                  {pagedRows.map((row) => {
                    const status = getStockStatus(
                      row.quantity,
                      row.reorderPoint,
                    );
                    const value = fromCents(
                      toCents(row.costPrice) * row.quantity,
                    );
                    return (
                      <li
                        key={`${row.productId}-${row.locationName}`}
                        className="rounded-xl border border-border bg-card p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              {row.name}
                            </p>
                            <p className="font-mono text-xs text-muted-foreground">
                              {row.sku} · {row.locationName}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold",
                              status.className,
                            )}
                          >
                            {status.label}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>
                            Qty: {formatQuantity(row.quantity)} (Reorder:{" "}
                            {formatQuantity(row.reorderPoint)})
                          </span>
                          <span className="font-semibold text-foreground">
                            {formatMoney(value)}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    Showing {formatQuantity(pagedRows.length)} of{" "}
                    {formatQuantity(filteredRows.length)}
                  </p>
                  <Pagination
                    page={safePage}
                    totalPages={totalPages}
                    onPageChange={setPage}
                  />
                </div>
              </>
            )}
          </section>
          </div>

          <div className="hidden space-y-5 text-sm print:block">
            <header className="flex items-start justify-between border-b-2 border-foreground/20 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Warka Stocks
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight">
                  Stock Summary Report
                </h1>
              </div>
              <div className="text-right text-xs text-muted-foreground">
                <p>Date: {getAddisDateString()}</p>
                {isMultiBranch && (
                  <p className="mt-0.5">
                    Branch: {selectedLocationName || "All branches"}
                  </p>
                )}
              </div>
            </header>

            <section className="rounded-lg border border-border p-4">
              <div className="grid grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Products</span>
                  <span className="font-semibold tabular-nums">
                    {formatQuantity(data.summary.productCount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total Units</span>
                  <span className="font-semibold tabular-nums">
                    {formatQuantity(data.summary.totalUnits)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Low Stock Items</span>
                  <span className="font-semibold tabular-nums">
                    {formatQuantity(data.summary.lowStockCount)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Out of Stock</span>
                  <span className="font-semibold tabular-nums">
                    {formatQuantity(data.summary.outOfStockCount)}
                  </span>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-dashed border-border pt-2.5 text-sm font-bold">
                <span>Total Stock Value (at cost)</span>
                <span className="tabular-nums">
                  {formatMoney(data.summary.stockValueAtCost)}
                </span>
              </div>
            </section>

            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b-2 border-foreground/20 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-2 pr-3 font-semibold">Product</th>
                  <th className="py-2 pr-3 font-semibold">SKU</th>
                  {isMultiBranch && (
                    <th className="py-2 pr-3 font-semibold">Branch</th>
                  )}
                  <th className="py-2 pr-3 text-right font-semibold">Qty</th>
                  <th className="py-2 pr-3 text-right font-semibold">Reorder</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 text-right font-semibold">Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRows.map((row) => {
                  const status = getStockStatus(row.quantity, row.reorderPoint);
                  const lineValue = fromCents(
                    toCents(row.costPrice) * Math.max(0, row.quantity),
                  );
                  return (
                    <tr key={`${row.productId}-${row.locationName}`}>
                      <td className="py-2 pr-3 font-medium">{row.name}</td>
                      <td className="py-2 pr-3 text-muted-foreground">
                        {row.sku}
                      </td>
                      {isMultiBranch && (
                        <td className="py-2 pr-3 text-muted-foreground">
                          {row.locationName}
                        </td>
                      )}
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {formatQuantity(row.quantity)}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-muted-foreground">
                        {formatQuantity(row.reorderPoint)}
                      </td>
                      <td className="py-2 pr-3 font-medium">{status.label}</td>
                      <td className="py-2 text-right font-medium tabular-nums">
                        {formatMoney(lineValue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <footer className="border-t border-dashed border-border pt-3 text-center text-[11px] text-muted-foreground">
              Generated by Warka Stocks &bull; {getAddisDateString()}
            </footer>
          </div>
        </div>
      )}
    </div>
  );
}

