"use client";

import { Download, Plus, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { lineTotal, sum } from "@/components/orders/cents";
import { PurchaseStatusBadge } from "@/components/purchases/PurchaseStatusBadge";
import { SuppliersPanel } from "@/components/suppliers/SuppliersPanel";
import { SupplierSelect } from "@/components/suppliers/SupplierSelect";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Pagination } from "@/components/tables/Pagination";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { formatDate, formatMoney, formatQuantity } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type {
  PurchaseOrder,
  PurchaseOrderStatus,
  Supplier,
} from "@/types/commerce";
import type { Product } from "@/types/inventory";

export interface PurchaseOrderFilters {
  status: PurchaseOrderStatus | "ALL";
  supplierId: string | null;
  expectedFrom: string;
  expectedTo: string;
}

export interface PurchasesViewProps {
  purchaseOrders?: PurchaseOrder[];
  suppliers?: Supplier[];
  products?: Product[];
  isLoading?: boolean;
  loadError?: unknown;
  page?: number;
  pageSize?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
  onFiltersChange?: (filters: PurchaseOrderFilters) => void;
  onExportCsv?: () => void;
  onRetry?: () => void;
  suppliersLoading?: boolean;
  suppliersError?: unknown;
  savingSupplier?: boolean;
  onCreateSupplier?: (input: {
    name: string;
    phone?: string;
    leadTimeDays: number;
  }) => Promise<void> | void;
}

const STATUS_TABS: { value: PurchaseOrderStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "DRAFT", label: "Draft" },
  { value: "ISSUED", label: "Issued" },
  { value: "PARTIALLY_RECEIVED", label: "Partially received" },
  { value: "RECEIVED", label: "Received" },
  { value: "CANCELLED", label: "Cancelled" },
];

function computeOrderTotals(po: PurchaseOrder) {
  let orderedUnits = 0;
  let receivedUnits = 0;
  const lineTotals: string[] = [];

  for (const item of po.items) {
    orderedUnits += item.quantityOrdered;
    receivedUnits += item.quantityReceived;
    lineTotals.push(lineTotal(item.unitCost, item.quantityOrdered));
  }

  return {
    orderedUnits,
    receivedUnits,
    amount: sum(lineTotals),
  };
}

export function PurchasesView({
  purchaseOrders = [],
  suppliers = [],
  products: _products = [],
  isLoading = false,
  loadError = null,
  page = 1,
  pageSize = 20,
  totalCount,
  onPageChange,
  onFiltersChange,
  onExportCsv,
  onRetry,
  suppliersLoading = false,
  suppliersError = null,
  savingSupplier = false,
  onCreateSupplier,
}: PurchasesViewProps) {
  void _products;
  const [activeTab, setActiveTab] = useState<"orders" | "suppliers">("orders");
  const [filters, setFilters] = useState<PurchaseOrderFilters>({
    status: "ALL",
    supplierId: null,
    expectedFrom: "",
    expectedTo: "",
  });

  const supplierNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const supplier of suppliers) {
      map.set(supplier.id, supplier.name);
    }
    return map;
  }, [suppliers]);

  const statusCounts = useMemo(() => {
    const counts: Record<PurchaseOrderStatus | "ALL", number> = {
      ALL: purchaseOrders.length,
      DRAFT: 0,
      ISSUED: 0,
      PARTIALLY_RECEIVED: 0,
      RECEIVED: 0,
      CANCELLED: 0,
    };
    for (const po of purchaseOrders) {
      counts[po.status] += 1;
    }
    return counts;
  }, [purchaseOrders]);

  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (filters.status !== "ALL" && po.status !== filters.status) {
        return false;
      }
      if (filters.supplierId && po.supplierId !== filters.supplierId) {
        return false;
      }
      const expectedDate = po.expectedAt ? po.expectedAt.slice(0, 10) : "";
      if (filters.expectedFrom && (!expectedDate || expectedDate < filters.expectedFrom)) {
        return false;
      }
      if (filters.expectedTo && (!expectedDate || expectedDate > filters.expectedTo)) {
        return false;
      }
      return true;
    });
  }, [purchaseOrders, filters]);

  const hasActiveFilters =
    filters.status !== "ALL" ||
    filters.supplierId !== null ||
    filters.expectedFrom !== "" ||
    filters.expectedTo !== "";

  function updateFilters(next: PurchaseOrderFilters) {
    setFilters(next);
    onFiltersChange?.(next);
  }

  function clearFilters() {
    updateFilters({
      status: "ALL",
      supplierId: null,
      expectedFrom: "",
      expectedTo: "",
    });
  }

  const effectiveTotal = totalCount ?? filteredOrders.length;
  const totalPages = Math.max(1, Math.ceil(effectiveTotal / Math.max(1, pageSize)));

  const columns: Column<PurchaseOrder>[] = [
    {
      key: "poNo",
      header: "PO #",
      render: (row) => (
        <Link
          href={`/purchases/${row.id}`}
          className="font-semibold text-primary hover:underline"
        >
          {row.poNo}
        </Link>
      ),
    },
    {
      key: "supplierId",
      header: "Supplier",
      render: (row) => (
        <span>{supplierNameById.get(row.supplierId) ?? "Unknown supplier"}</span>
      ),
    },
    {
      key: "expectedAt",
      header: "Expected",
      render: (row) => (
        <span className="text-muted-foreground">
          {formatDate(row.expectedAt)}
        </span>
      ),
    },
    {
      key: "items",
      header: "Ordered",
      render: (row) => {
        const { orderedUnits } = computeOrderTotals(row);
        return <span>{formatQuantity(orderedUnits)}</span>;
      },
    },
    {
      key: "id",
      header: "Received",
      render: (row) => {
        const { receivedUnits } = computeOrderTotals(row);
        return <span>{formatQuantity(receivedUnits)}</span>;
      },
    },
    {
      key: "poNo",
      header: "Amount",
      render: (row) => {
        const { amount } = computeOrderTotals(row);
        return <span className="font-semibold">{formatMoney(amount)}</span>;
      },
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <PurchaseStatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* TODO: replace with shared Tabs */}
      <div
        role="tablist"
        aria-label="Procurement sections"
        className="flex items-center gap-2 border-b border-border pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "orders"}
          onClick={() => setActiveTab("orders")}
          className={cn(
            "min-h-11 cursor-pointer rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            activeTab === "orders"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:bg-accent",
          )}
        >
          Purchase orders
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "suppliers"}
          onClick={() => setActiveTab("suppliers")}
          className={cn(
            "min-h-11 cursor-pointer rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            activeTab === "suppliers"
              ? "bg-primary text-primary-foreground"
              : "border border-border bg-card text-muted-foreground hover:bg-accent",
          )}
        >
          Suppliers
        </button>
      </div>

      {activeTab === "suppliers" ? (
        <SuppliersPanel
          suppliers={suppliers}
          isLoading={suppliersLoading}
          loadError={suppliersError}
          saving={savingSupplier}
          onCreateSupplier={onCreateSupplier}
        />
      ) : (
        <div className="space-y-4">
          {/* TODO: replace with shared Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() =>
                  updateFilters({ ...filters, status: tab.value })
                }
                className={cn(
                  "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  filters.status === tab.value
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground hover:bg-accent",
                )}
              >
                {tab.label} ({formatQuantity(statusCounts[tab.value])})
              </button>
            ))}
          </div>

          <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_auto] lg:items-end">
            <div>
              <Label className="mb-1.5 block">Supplier</Label>
              <SupplierSelect
                suppliers={suppliers}
                value={filters.supplierId}
                onChange={(supplierId) =>
                  updateFilters({ ...filters, supplierId })
                }
                placeholder="All suppliers"
              />
            </div>

            <div>
              <Label htmlFor="po-expected-from">Expected from</Label>
              <DatePicker
                id="po-expected-from"
                value={filters.expectedFrom}
                onChange={(val) =>
                  updateFilters({ ...filters, expectedFrom: val })
                }
                placeholder="From date"
                className="mt-1.5"
              />
            </div>

            <div>
              <Label htmlFor="po-expected-to">Expected to</Label>
              <DatePicker
                id="po-expected-to"
                value={filters.expectedTo}
                onChange={(val) =>
                  updateFilters({ ...filters, expectedTo: val })
                }
                placeholder="To date"
                className="mt-1.5"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasActiveFilters && (
                <Button type="button" variant="outline" onClick={clearFilters}>
                  <X className="size-4" aria-hidden="true" />
                  <span>Clear filters</span>
                </Button>
              )}

              {/* TODO: connect Export CSV handler when backend endpoint is ready */}
              <Button
                type="button"
                variant="outline"
                disabled={!onExportCsv}
                onClick={onExportCsv}
              >
                <Download className="size-4" aria-hidden="true" />
                <span>Export CSV</span>
              </Button>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-3" role="status" aria-label="Loading purchase orders">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-16 animate-pulse rounded-xl bg-muted"
                />
              ))}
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
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6">
              <EmptyState
                title={
                  hasActiveFilters
                    ? "No matching purchase orders"
                    : "No purchase orders yet"
                }
                description={
                  hasActiveFilters
                    ? "Try clearing or adjusting your filters."
                    : "Create your first purchase order to start tracking deliveries."
                }
                action={
                  hasActiveFilters ? (
                    <Button type="button" variant="outline" onClick={clearFilters}>
                      Clear filters
                    </Button>
                  ) : (
                    <Link
                      href="/purchases/new"
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      <span>New purchase order</span>
                    </Link>
                  )
                }
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={columns}
                  data={filteredOrders}
                  getRowId={(row) => row.id}
                />
              </div>

              <ul className="space-y-3 md:hidden">
                {filteredOrders.map((po) => {
                  const { orderedUnits, receivedUnits, amount } =
                    computeOrderTotals(po);
                  return (
                    <li key={po.id}>
                      <Link
                        href={`/purchases/${po.id}`}
                        className="block min-h-11 rounded-xl border border-border bg-card p-4 shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-primary">
                            {po.poNo}
                          </span>
                          <PurchaseStatusBadge status={po.status} />
                        </div>

                        <p className="mt-1 text-sm font-medium text-foreground">
                          {supplierNameById.get(po.supplierId) ??
                            "Unknown supplier"}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>Expected: {formatDate(po.expectedAt)}</span>
                          <span>
                            {formatQuantity(receivedUnits)}/
                            {formatQuantity(orderedUnits)} units
                          </span>
                          <span className="font-semibold text-foreground">
                            {formatMoney(amount)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Showing {formatQuantity(filteredOrders.length)} of{" "}
                  {formatQuantity(effectiveTotal)}
                </p>
                {onPageChange && (
                  <Pagination
                    page={page}
                    totalPages={totalPages}
                    onPageChange={onPageChange}
                  />
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

