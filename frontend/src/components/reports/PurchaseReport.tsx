"use client";

import { useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { downloadBackendCsv } from "@/components/reports/csv";
import {
  getPresetRange,
  ReportToolbar,
  type ReportDateRange,
} from "@/components/reports/ReportToolbar";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { getErrorMessage } from "@/lib/errors";
import { formatDate, formatMoney, formatQuantity } from "@/lib/formatters";
import type { Location } from "@/types/platform";

export interface PurchaseReportRow {
  purchaseOrderId: string;
  poNumber: string;
  status: "DRAFT" | "ISSUED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "CANCELLED";
  supplierName: string;
  branchName: string | null;
  orderedAt: string;
  expectedDate: string | null;
  receivedAt: string | null;
  overdue: boolean;
  unitsOrdered: number;
  unitsReceived: number;
  orderedValue: string;
  receivedValue: string;
}

export interface PurchaseReportGroupRow {
  id: string | null;
  name: string;
  orders: number;
  orderedValue: string;
  receivedValue: string;
}

export interface PurchaseReportData {
  summary: {
    orderCount: number;
    orderedValue: string;
    receivedValue: string;
    outstandingValue: string;
    overdueCount: number;
  };
  bySupplier: PurchaseReportGroupRow[];
  byBranch: PurchaseReportGroupRow[];
  orders: PurchaseReportRow[];
}

const STATUS_LABEL: Record<PurchaseReportRow["status"], string> = {
  DRAFT: "Draft",
  ISSUED: "Issued",
  PARTIALLY_RECEIVED: "Partly received",
  RECEIVED: "Received",
  CANCELLED: "Cancelled",
};

function groupColumns(header: string): Column<PurchaseReportGroupRow>[] {
  return [
    {
      key: "name",
      header,
      render: (row) => <span className="font-medium">{row.name}</span>,
    },
    { key: "orders", header: "Orders", render: (row) => formatQuantity(row.orders) },
    {
      key: "orderedValue",
      header: "Ordered",
      render: (row) => formatMoney(row.orderedValue),
    },
    {
      key: "receivedValue",
      header: "Received",
      render: (row) => formatMoney(row.receivedValue),
    },
  ];
}

const orderColumns: Column<PurchaseReportRow>[] = [
  {
    key: "poNumber",
    header: "Order",
    render: (row) => <span className="font-medium">{row.poNumber}</span>,
  },
  { key: "supplierName", header: "Supplier" },
  { key: "branchName", header: "Branch", render: (row) => row.branchName ?? "—" },
  { key: "orderedAt", header: "Ordered", render: (row) => formatDate(row.orderedAt) },
  {
    key: "expectedDate",
    header: "Expected",
    render: (row) =>
      row.expectedDate ? (
        <span className={row.overdue ? "font-semibold text-danger" : undefined}>
          {formatDate(row.expectedDate)}
          {row.overdue && " (overdue)"}
        </span>
      ) : (
        "—"
      ),
  },
  { key: "status", header: "Status", render: (row) => STATUS_LABEL[row.status] },
  {
    key: "unitsReceived",
    header: "Units received",
    render: (row) =>
      `${formatQuantity(row.unitsReceived)} of ${formatQuantity(row.unitsOrdered)}`,
  },
  {
    key: "orderedValue",
    header: "Value",
    render: (row) => (
      <span className="font-semibold">{formatMoney(row.orderedValue)}</span>
    ),
  },
];

export function PurchaseReport({
  data = null,
  locations = [],
  isMultiBranch = false,
  defaultLocationId = "",
  isLoading = false,
  loadError = null,
  onRetry,
  onFiltersChange,
}: {
  data?: PurchaseReportData | null;
  locations?: Location[];
  isMultiBranch?: boolean;
  defaultLocationId?: string;
  isLoading?: boolean;
  loadError?: unknown;
  onRetry?: () => void;
  onFiltersChange?: (filters: {
    from?: string;
    to?: string;
    locationId?: string;
  }) => void;
}) {
  const [dateRange, setDateRange] = useState<ReportDateRange>(() =>
    getPresetRange("30d"),
  );
  const [locationOverride, setLocationOverride] = useState<string | null>(null);
  const locationId = isMultiBranch ? (locationOverride ?? defaultLocationId) : "";
  const hasData = Boolean(data && data.orders.length > 0);
  const branchName = locations.find((l) => l.id === locationId)?.name;

  async function exportCsv() {
    const params = new URLSearchParams(dateRange as unknown as Record<string, string>);
    if (locationId) params.set("locationId", locationId);
    await downloadBackendCsv(
      `/reports/purchases.csv?${params.toString()}`,
      `purchase-report-${dateRange.from}-to-${dateRange.to}.csv`,
    );
  }

  return (
    <div className="space-y-5">
      <div className="print:hidden">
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
          onDateRangeChange={(next) => {
            setDateRange(next);
            if (next.from && next.to && next.from <= next.to) {
              onFiltersChange?.(next);
            }
          }}
          isLoading={isLoading}
          hasData={hasData}
          onExportCsv={() => void exportCsv()}
          onExportPdf={() => window.print()}
        />
      </div>

      {isLoading ? (
        <LoadingState message="Loading purchase report..." />
      ) : loadError ? (
        <ErrorState description={getErrorMessage(loadError)} onRetry={onRetry} />
      ) : !data || !hasData ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <EmptyState
            title="No purchase orders in this period"
            description={`No purchase orders between ${dateRange.from} and ${dateRange.to}.`}
          />
        </div>
      ) : (
        <div className="space-y-5">
          <p className="hidden text-sm print:block">
            {dateRange.from} to {dateRange.to}, {branchName ?? "all branches"}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Orders", formatQuantity(data.summary.orderCount)],
              ["Ordered", formatMoney(data.summary.orderedValue)],
              ["Received", formatMoney(data.summary.receivedValue)],
              ["Still to arrive", formatMoney(data.summary.outstandingValue)],
              ["Overdue", formatQuantity(data.summary.overdueCount)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl border border-border bg-card p-4 shadow-xs"
              >
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-bold text-foreground">{value}</p>
              </div>
            ))}
          </div>

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">By supplier</h2>
            <DataTable
              columns={groupColumns("Supplier")}
              data={data.bySupplier}
              getRowId={(row) => row.id ?? row.name}
            />
          </section>

          {isMultiBranch && !locationId && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">By branch</h2>
              <DataTable
                columns={groupColumns("Branch")}
                data={data.byBranch}
                getRowId={(row) => row.id ?? row.name}
              />
            </section>
          )}

          <section className="space-y-3">
            <h2 className="text-sm font-semibold text-foreground">Purchase orders</h2>
            {data.summary.orderCount > data.orders.length && (
              <p className="text-xs text-muted-foreground">
                Showing the latest {formatQuantity(data.orders.length)} of{" "}
                {formatQuantity(data.summary.orderCount)}. Export CSV for all of them.
              </p>
            )}
            <DataTable
              columns={orderColumns}
              data={data.orders}
              getRowId={(row) => row.purchaseOrderId}
            />
          </section>
        </div>
      )}
    </div>
  );
}
