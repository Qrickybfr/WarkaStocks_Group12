"use client";

import { Download, Plus, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { lineTotal, sum } from "@/components/orders/cents";
import {
  CancelOrderDialog,
  ReceiveConfirmDialog,
  type ReceiveLineSelection,
} from "@/components/purchases/PurchaseActionDialogs";
import { PurchaseStatusBadge } from "@/components/purchases/PurchaseStatusBadge";
import { SuppliersPanel } from "@/components/suppliers/SuppliersPanel";
import { SupplierSelect } from "@/components/suppliers/SupplierSelect";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Pagination } from "@/components/tables/Pagination";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { addisDateKey, formatDate, formatMoney, formatQuantity } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type {
  PurchaseOrder,
  PurchaseOrderStatus,
  Supplier,
} from "@/types/commerce";
import type { Product } from "@/types/inventory";
import type { Location } from "@/types/platform";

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
  locations?: Location[];
  isMultiBranch?: boolean;
  canCreate?: boolean;
  canCancel?: boolean;
  canReceive?: boolean;
  canManageSuppliers?: boolean;
  isLoading?: boolean;
  loadError?: unknown;
  page?: number;
  pageSize?: number;
  totalCount?: number;
  savingAction?: boolean;
  onPageChange?: (page: number) => void;
  onFiltersChange?: (filters: PurchaseOrderFilters) => void;
  onReceiveOrder?: (
    id: string,
    idempotencyKey: string,
    items: ReceiveLineSelection[],
    note: string,
    locationId?: string,
  ) => Promise<void> | void;
  onIssueOrder?: (id: string) => Promise<void> | void;
  onCancelOrder?: (id: string) => Promise<void> | void;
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
  { value: "PENDING", label: "Pending" },
  { value: "PARTIALLY_RECEIVED", label: "Partially received" },
  { value: "RECEIVED", label: "Received" },
  { value: "CANCELLED", label: "Cancelled" },
];

function isPendingGroupStatus(status: PurchaseOrderStatus): boolean {
  return status === "ISSUED" || status === "PENDING";
}

function isPoReceivable(status: PurchaseOrderStatus): boolean {
  return (
    status === "ISSUED" ||
    status === "PARTIALLY_RECEIVED" ||
    status === "PENDING"
  );
}

function isPoCancellable(po: PurchaseOrder): boolean {
  if (po.status !== "DRAFT" && !isPendingGroupStatus(po.status)) return false;
  return po.items.every((item) => (item.quantityReceived ?? 0) === 0);
}

export function computeOrderTotals(po: PurchaseOrder) {
  let orderedUnits = 0;
  let receivedUnits = 0;
  const lineTotals: string[] = [];

  for (const item of po.items) {
    orderedUnits += item.quantityOrdered;
    receivedUnits += item.quantityReceived ?? 0;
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
  products = [],
  locations = [],
  isMultiBranch = false,
  canCreate = true,
  canCancel = true,
  canReceive = true,
  canManageSuppliers = true,
  isLoading = false,
  loadError = null,
  page = 1,
  pageSize = 20,
  totalCount,
  savingAction = false,
  onPageChange,
  onFiltersChange,
  onReceiveOrder,
  onIssueOrder,
  onCancelOrder,
  onExportCsv,
  onRetry,
  suppliersLoading = false,
  suppliersError = null,
  savingSupplier = false,
  onCreateSupplier,
}: PurchasesViewProps) {
  const [activeTab, setActiveTab] = useState<"orders" | "suppliers">("orders");
  const [filters, setFilters] = useState<PurchaseOrderFilters>({
    status: "ALL",
    supplierId: null,
    expectedFrom: "",
    expectedTo: "",
  });

  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [receiveIdemKey, setReceiveIdemKey] = useState<string>("");
  const [cancelTarget, setCancelTarget] = useState<PurchaseOrder | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [localSaving, setLocalSaving] = useState(false);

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
      PENDING: 0,
      PARTIALLY_RECEIVED: 0,
      RECEIVED: 0,
      CANCELLED: 0,
    };
    for (const po of purchaseOrders) {
      if (isPendingGroupStatus(po.status)) {
        counts.PENDING += 1;
      } else if (po.status in counts) {
        counts[po.status] += 1;
      }
    }
    return counts;
  }, [purchaseOrders]);

  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter((po) => {
      if (filters.status !== "ALL") {
        if (filters.status === "PENDING") {
          if (!isPendingGroupStatus(po.status)) return false;
        } else if (po.status !== filters.status) {
          return false;
        }
      }
      if (filters.supplierId && po.supplierId !== filters.supplierId) {
        return false;
      }
      const expectedDate = addisDateKey(po.expectedAt);
      if (
        filters.expectedFrom &&
        (!expectedDate || expectedDate < filters.expectedFrom)
      ) {
        return false;
      }
      if (
        filters.expectedTo &&
        (!expectedDate || expectedDate > filters.expectedTo)
      ) {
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
  const totalPages = Math.max(
    1,
    Math.ceil(effectiveTotal / Math.max(1, pageSize)),
  );
  const isBusy = savingAction || localSaving;

  async function handleConfirmReceive(
    items: ReceiveLineSelection[],
    note: string,
  ) {
    if (!receiveTarget || localSaving || savingAction) return;
    setDialogError(null);
    setLocalSaving(true);
    try {
      await onReceiveOrder?.(
        receiveTarget.id,
        receiveIdemKey,
        items,
        note,
        receiveTarget.locationId || undefined,
      );
      setReceiveTarget(null);
    } catch (error) {
      setDialogError(
        error instanceof Error && error.message
          ? error.message
          : getErrorMessage(error),
      );
    } finally {
      setLocalSaving(false);
    }
  }

  async function handleIssueOrder(id: string) {
    if (localSaving || savingAction) return;
    setDialogError(null);
    setLocalSaving(true);
    try {
      await onIssueOrder?.(id);
    } catch (error) {
      setDialogError(
        error instanceof Error && error.message
          ? error.message
          : getErrorMessage(error),
      );
    } finally {
      setLocalSaving(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget || localSaving || savingAction) return;
    setDialogError(null);
    setLocalSaving(true);
    try {
      await onCancelOrder?.(cancelTarget.id);
      setCancelTarget(null);
    } catch (error) {
      setDialogError(
        error instanceof Error && error.message
          ? error.message
          : getErrorMessage(error),
      );
    } finally {
      setLocalSaving(false);
    }
  }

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
        <span>
          {row.supplierName ??
            supplierNameById.get(row.supplierId) ??
            "Unknown supplier"}
        </span>
      ),
    },
    {
      key: "expectedAt",
      header: "Expected",
      render: (row) => (
        <span className="whitespace-nowrap text-muted-foreground">
          {formatDate(row.expectedAt)}
        </span>
      ),
    },
    {
      key: "items",
      header: "Received / ordered",
      render: (row) => {
        const { orderedUnits, receivedUnits } = computeOrderTotals(row);
        return (
          <span className="tabular-nums">
            {formatQuantity(receivedUnits)} / {formatQuantity(orderedUnits)}
          </span>
        );
      },
    },
    {
      key: "locationId",
      header: "Amount",
      render: (row) => {
        const { amount } = computeOrderTotals(row);
        return (
          <span className="whitespace-nowrap font-semibold tabular-nums">
            {formatMoney(amount)}
          </span>
        );
      },
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <PurchaseStatusBadge status={row.status} />,
    },
    {
      key: "id",
      header: "Actions",
      render: (row) => {
        const showReceive = canReceive && isPoReceivable(row.status);
        const showIssue = canCreate && row.status === "DRAFT";
        const showCancel = canCancel && isPoCancellable(row);
        if (!showReceive && !showIssue && !showCancel) return null;
        return (
          <div className="flex items-center gap-2">
            {showIssue && (
              <Button
                type="button"
                size="sm"
                disabled={isBusy}
                className="min-h-11 px-3"
                onClick={() => void handleIssueOrder(row.id)}
              >
                Issue
              </Button>
            )}
            {showReceive && (
              <Button
                type="button"
                size="sm"
                disabled={isBusy}
                className="min-h-11 px-3"
                onClick={() => {
                  setDialogError(null);
                  setReceiveIdemKey(crypto.randomUUID());
                  setReceiveTarget(row);
                }}
              >
                Received
              </Button>
            )}
            {showCancel && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                className="min-h-11 px-3 text-danger hover:bg-danger-soft"
                onClick={() => {
                  setDialogError(null);
                  setCancelTarget(row);
                }}
              >
                Cancel
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const receiveBranchName = receiveTarget
    ? (locations.find((l) => l.id === receiveTarget.locationId)?.name ?? null)
    : null;

  return (
    <div className="space-y-5">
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

        {canManageSuppliers && (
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
        )}
      </div>

      {canManageSuppliers && activeTab === "suppliers" ? (
        <SuppliersPanel
          suppliers={suppliers}
          isLoading={suppliersLoading}
          loadError={suppliersError}
          saving={savingSupplier}
          onCreateSupplier={onCreateSupplier}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => updateFilters({ ...filters, status: tab.value })}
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

              {onExportCsv && (
                <Button type="button" variant="outline" onClick={onExportCsv}>
                  <Download className="size-4" aria-hidden="true" />
                  <span>Export CSV</span>
                </Button>
              )}
            </div>
          </div>

          {isLoading ? (
            <div
              className="space-y-3"
              role="status"
              aria-label="Loading purchase orders"
            >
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
                  ) : canCreate ? (
                    <Link
                      href="/purchases/new"
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                      <span>New purchase order</span>
                    </Link>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <DataTable
                  columns={columns}
                  data={filteredOrders}
                  getRowId={(row) => row.id}
                />
              </div>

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

      <ReceiveConfirmDialog
        order={receiveTarget}
        products={products}
        branchName={receiveBranchName}
        isMultiBranch={isMultiBranch}
        saving={isBusy}
        error={dialogError}
        onClose={() => setReceiveTarget(null)}
        onConfirm={(items, note) => void handleConfirmReceive(items, note)}
      />

      <CancelOrderDialog
        order={cancelTarget}
        saving={isBusy}
        error={dialogError}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />
    </div>
  );
}
