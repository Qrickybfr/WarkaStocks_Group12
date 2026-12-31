"use client";

import { Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { OrderStatusBadge } from "@/components/orders/OrderStatusBadge";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Pagination } from "@/components/tables/Pagination";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { getErrorMessage } from "@/lib/errors";
import {
  addisDateKey,
  formatDateTime,
  formatMoney,
  formatQuantity,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { Customer, OrderStatus, SalesOrder } from "@/types/commerce";
import type { Location } from "@/types/platform";

export interface OrdersViewProps {
  orders?: SalesOrder[];
  customers?: Customer[];
  locations?: Location[];
  isMultiBranch?: boolean;
  readOnly?: boolean;
  isLoading?: boolean;
  loadError?: unknown;
  page?: number;
  pageSize?: number;
  totalCount?: number;
  onRetry?: () => void;
  onPageChange?: (page: number) => void;
}

const STATUS_TABS: { value: OrderStatus | "ALL"; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export function OrdersView({
  orders = [],
  customers = [],
  locations = [],
  isMultiBranch = false,
  readOnly = false,
  isLoading = false,
  loadError = null,
  page = 1,
  pageSize = 20,
  totalCount,
  onRetry,
  onPageChange,
}: OrdersViewProps) {
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [branchFilter, setBranchFilter] = useState("");

  const customerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of customers) {
      map.set(c.id, c.name);
    }
    return map;
  }, [customers]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "ALL" && order.status !== statusFilter) {
        return false;
      }
      if (branchFilter && order.locationId !== branchFilter) return false;
      const customerName = order.customerId
        ? (customerNameById.get(order.customerId) ??
          order.customer?.name ??
          "Customer")
        : "Walk-in customer";
      if (
        q &&
        !order.orderNo.toLowerCase().includes(q) &&
        !customerName.toLowerCase().includes(q)
      ) {
        return false;
      }
      const orderDate = addisDateKey(order.createdAt);
      if (dateFrom && (!orderDate || orderDate < dateFrom)) return false;
      if (dateTo && (!orderDate || orderDate > dateTo)) return false;
      return true;
    });
  }, [orders, statusFilter, search, dateFrom, dateTo, customerNameById, branchFilter]);

  const hasFilters =
    statusFilter !== "ALL" || search !== "" || dateFrom !== "" || dateTo !== "" || branchFilter !== "";

  function clearFilters() {
    setStatusFilter("ALL");
    setSearch("");
    setDateFrom("");
    setDateTo("");
    setBranchFilter("");
  }

  const effectiveTotal = totalCount ?? filteredOrders.length;
  const totalPages = Math.max(
    1,
    Math.ceil(effectiveTotal / Math.max(1, pageSize)),
  );

  const branchNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const loc of locations) {
      map.set(loc.id, loc.name);
    }
    return map;
  }, [locations]);

  const columns: Column<SalesOrder>[] = [
    {
      key: "orderNo",
      header: "Order #",
      render: (row) => (
        <Link
          href={`/orders/${row.id}`}
          className="font-semibold text-primary hover:underline"
        >
          {row.orderNo}
        </Link>
      ),
    },
    {
      key: "customerId",
      header: "Customer",
      render: (row) => {
        if (!row.customerId) {
          return <span className="text-muted-foreground">Walk-in</span>;
        }
        const name = customerNameById.get(row.customerId) ??
          row.customer?.name ??
          row.customerId;
        return (
          <Link
            href={`/customers/${row.customerId}`}
            className="font-medium text-foreground hover:text-primary hover:underline"
          >
            {name}
          </Link>
        );
      },
    },
    ...(isMultiBranch
      ? [
          {
            key: "locationId" as const,
            header: "Branch",
            render: (row: SalesOrder) => (
              <span className="text-muted-foreground">
                {row.branchName ?? branchNameById.get(row.locationId) ?? "-"}
              </span>
            ),
          },
        ]
      : []),
    {
      key: "soldBy",
      header: "Sold by",
      render: (row) => (
        <span className="text-muted-foreground">{row.soldBy ?? "-"}</span>
      ),
    },
    {
      key: "createdAt",
      header: "Date",
      render: (row) => (
        <span className="text-muted-foreground">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "total",
      header: "Amount",
      render: (row) => (
        <span className="font-semibold">{formatMoney(row.total)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <OrderStatusBadge status={row.status} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={cn(
                "min-h-11 cursor-pointer rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                statusFilter === tab.value
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-muted-foreground hover:bg-accent",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {!readOnly && (
          <Link
            href="/orders/new"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>New sale</span>
          </Link>
        )}
      </div>

      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto] lg:items-end">
        <div>
          <Label htmlFor="orders-search">Search</Label>
          <div className="relative mt-1.5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="orders-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Order # or customer..."
              className="pl-9"
            />
          </div>
        </div>

        <div>
          <Label htmlFor="orders-date-from">From</Label>
          <DatePicker
            id="orders-date-from"
            value={dateFrom}
            onChange={setDateFrom}
            placeholder="From date"
            className="mt-1.5"
          />
        </div>

        <div>
          <Label htmlFor="orders-date-to">To</Label>
          <DatePicker
            id="orders-date-to"
            value={dateTo}
            onChange={setDateTo}
            placeholder="To date"
            className="mt-1.5"
          />
        </div>

        {isMultiBranch && (
          <div>
            <Label htmlFor="orders-branch">Branch</Label>
            <Select
              id="orders-branch"
              value={branchFilter}
              onValueChange={setBranchFilter}
              className="mt-1.5"
            >
              <option value="">All branches</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </Select>
          </div>
        )}

        {hasFilters && (
          <Button type="button" variant="outline" onClick={clearFilters}>
            <X className="size-4" aria-hidden="true" />
            <span>Clear</span>
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3" role="status" aria-label="Loading orders">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-16 animate-pulse rounded-xl bg-muted" />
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
            title={hasFilters ? "No matching orders" : "No orders yet"}
            description={
              hasFilters
                ? "Try clearing or adjusting your filters."
                : readOnly
                  ? "Sales orders recorded by your team will appear here."
                  : "Record your first sale to see it listed here."
            }
            action={
              hasFilters ? (
                <Button type="button" variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : !readOnly ? (
                <Link
                  href="/orders/new"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  <span>New sale</span>
                </Link>
              ) : undefined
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
            {filteredOrders.map((order) => {
              const customerName = order.customerId
                ? (customerNameById.get(order.customerId) ?? order.customerId)
                : "Walk-in customer";
              return (
                <li key={order.id}>
                  <Link
                    href={`/orders/${order.id}`}
                    className="block min-h-11 rounded-xl border border-border bg-card p-4 shadow-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-primary">
                        {order.orderNo}
                      </span>
                      <OrderStatusBadge status={order.status} />
                    </div>
                    <p className="mt-1 text-sm font-medium text-foreground">
                      {customerName}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>{formatDateTime(order.createdAt)}</span>
                      <span className="font-semibold text-foreground">
                        {formatMoney(order.total)}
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
  );
}

