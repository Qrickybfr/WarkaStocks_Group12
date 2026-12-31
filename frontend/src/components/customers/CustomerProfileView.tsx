"use client";

import { Pencil, Phone } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  CustomerFormDialog,
  type CustomerFormSubmitInput,
} from "@/components/customers/CustomerFormDialog";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { sum } from "@/components/orders/cents";
import { OrderStatusBadge } from "@/components/orders/OrderStatusBadge";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/errors";
import {
  formatDateTime,
  formatMoney,
  formatQuantity,
} from "@/lib/formatters";
import type { Customer, SalesOrder } from "@/types/commerce";

export interface CustomerProfileViewProps {
  customer?: Customer | null;
  orders?: SalesOrder[];
  readOnly?: boolean;
  isLoading?: boolean;
  loadError?: unknown;
  saving?: boolean;
  onRetry?: () => void;
  onUpdateCustomer?: (
    id: string,
    input: CustomerFormSubmitInput,
  ) => Promise<void> | void;
}

export function CustomerProfileView({
  customer = null,
  orders = [],
  readOnly = false,
  isLoading = false,
  loadError = null,
  saving = false,
  onRetry,
  onUpdateCustomer,
}: CustomerProfileViewProps) {
  const [editOpen, setEditOpen] = useState(false);

  const sortedOrders = useMemo(() => {
    return [...orders].sort((a, b) => {
      const aTime = new Date(a.createdAt).getTime();
      const bTime = new Date(b.createdAt).getTime();
      return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
    });
  }, [orders]);

  const totalSpent = useMemo(
    () =>
      sum(
        sortedOrders
          .filter((o) => o.status === "CONFIRMED" || o.status === "COMPLETED")
          .map((order) => order.total),
      ),
    [sortedOrders],
  );

  if (isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading customer">
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
        <div className="h-56 animate-pulse rounded-xl bg-muted" />
      </div>
    );
  }

  if (loadError) {
    return (
      <ErrorState
        description={
          typeof loadError === "string"
            ? loadError
            : getErrorMessage(loadError)
        }
        onRetry={onRetry}
      />
    );
  }

  if (!customer) {
    return (
      <div className="rounded-xl border border-border bg-card p-6">
        <EmptyState
          title="Customer not found"
          description="The requested customer could not be found."
        />
      </div>
    );
  }

  const orderColumns: Column<SalesOrder>[] = [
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
      key: "createdAt",
      header: "Date & time",
      render: (row) => (
        <span className="text-muted-foreground">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: "total",
      header: "Total",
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
    <div className="space-y-5">
      <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">
              {customer.name}
            </h2>

            <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">Phone</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {customer.phone ? (
                    <a
                      href={`tel:${customer.phone}`}
                      className="inline-flex min-h-11 items-center gap-1.5 text-primary hover:underline"
                    >
                      <Phone className="size-3.5" aria-hidden="true" />
                      <span>{customer.phone}</span>
                    </a>
                  ) : (
                    "-"
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {customer.email || "-"}
                </dd>
              </div>

              <div>
                <dt className="text-xs text-muted-foreground">Address</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {customer.address || "-"}
                </dd>
              </div>

              {customer.notes && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-muted-foreground">Notes</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {customer.notes}
                  </dd>
                </div>
              )}

              {customer.capturedBy && (
                <div>
                  <dt className="text-xs text-muted-foreground">Recorded by</dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {customer.capturedBy}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {!readOnly && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditOpen(true)}
              aria-label={`Edit ${customer.name}`}
            >
              <Pencil className="size-4" aria-hidden="true" />
              <span>Edit</span>
            </Button>
          )}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Orders</p>
          <p className="mt-1 text-2xl font-bold text-foreground">
            {formatQuantity(sortedOrders.length)}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <p className="text-xs text-muted-foreground">Total spent</p>
          <p className="mt-1 text-2xl font-bold text-foreground">
            {formatMoney(totalSpent)}
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">Order history</h3>

        {sortedOrders.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6">
            <EmptyState
              title="No orders yet"
              description="This customer has not placed any orders yet."
            />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={orderColumns}
                data={sortedOrders}
                getRowId={(row) => row.id}
              />
            </div>

            <ul className="space-y-3 md:hidden">
              {sortedOrders.map((order) => (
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
                    <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span>{formatDateTime(order.createdAt)}</span>
                      <span className="font-semibold text-foreground">
                        {formatMoney(order.total)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <CustomerFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        customer={customer}
        saving={saving}
        onSubmit={async (input) => {
          await onUpdateCustomer?.(customer.id, input);
        }}
      />
    </div>
  );
}

