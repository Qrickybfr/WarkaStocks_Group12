"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { ErrorState } from "@/components/feedback/ErrorState";
import { SuccessMessage } from "@/components/feedback/SuccessMessage";
import { OrderStatusBadge } from "@/components/orders/OrderStatusBadge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/errors";
import {
  formatDateTime,
  formatMoney,
  formatQuantity,
} from "@/lib/formatters";
import type { Customer, SalesOrder } from "@/types/commerce";
import type { Product } from "@/types/inventory";

export interface OrderDetailViewProps {
  order?: SalesOrder | null;
  customer?: Customer | null;
  products?: Product[];
  branchName?: string | null;
  readOnly?: boolean;
  isLoading?: boolean;
  loadError?: unknown;
  saving?: boolean;
  onRetry?: () => void;
  onMarkComplete?: () => Promise<void> | void;
}

export function OrderDetailView({
  order = null,
  customer = null,
  products = [],
  branchName = null,
  readOnly = false,
  isLoading = false,
  loadError = null,
  saving = false,
  onRetry,
  onMarkComplete,
}: OrderDetailViewProps) {
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [completedMsg, setCompletedMsg] = useState(false);

  const productNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      map.set(p.id, p.name);
    }
    return map;
  }, [products]);

  if (isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading order">
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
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

  if (!order) {
    return (
      <div className="rounded-xl border border-border bg-card p-6">
        <EmptyState
          title="Order not found"
          description="The requested sales order could not be found."
        />
      </div>
    );
  }

  async function handleComplete() {
    setActionError(null);
    setSubmitting(true);
    try {
      await onMarkComplete?.();
      setCompletedMsg(true);
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const isBusy = saving || submitting;
  const canComplete = !readOnly && order.status === "CONFIRMED";

  return (
    <div className="space-y-5">
      {completedMsg && <SuccessMessage message="Order marked as complete." />}
      {actionError && <ErrorMessage message={actionError} />}

      <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold text-foreground">
                {order.orderNo}
              </h2>
              <OrderStatusBadge status={order.status} />
            </div>

            <p className="text-sm text-foreground">
              Customer:{" "}
              {order.customerId ? (
                <Link
                  href={`/customers/${order.customerId}`}
                  className="font-medium text-primary hover:underline"
                >
                  {customer?.name ?? order.customerId}
                </Link>
              ) : (
                <span className="text-muted-foreground">Walk-in customer</span>
              )}
            </p>

            <p className="text-xs text-muted-foreground">
              Date: {formatDateTime(order.createdAt)}
            </p>
            {branchName && (
              <p className="text-xs text-muted-foreground">
                Branch: <span className="font-medium text-foreground">{branchName}</span>
              </p>
            )}
          </div>

          {canComplete && (
            <Button
              type="button"
              disabled={isBusy}
              onClick={() => void handleComplete()}
            >
              {isBusy ? "Saving..." : "Mark complete"}
            </Button>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card shadow-xs">
        <div className="border-b border-border px-5 py-3.5">
          <h3 className="text-sm font-semibold text-foreground">Order items</h3>
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Quantity</th>
                <th className="px-4 py-3 font-medium">Unit price</th>
                <th className="px-5 py-3 text-right font-medium">Line total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {order.items.map((item) => {
                const name =
                  productNameById.get(item.productId) ?? item.productId;
                return (
                  <tr key={item.productId} className="hover:bg-muted/40">
                    <td className="px-5 py-3 font-medium">{name}</td>
                    <td className="px-4 py-3">
                      {formatQuantity(item.quantity)}
                    </td>
                    <td className="px-4 py-3">{formatMoney(item.unitPrice)}</td>
                    <td className="px-5 py-3 text-right font-semibold">
                      {formatMoney(item.lineTotal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-border bg-muted/40">
              <tr>
                <td colSpan={3} className="px-5 py-3 text-right font-semibold">
                  Order total
                </td>
                <td className="px-5 py-3 text-right font-semibold">
                  {formatMoney(order.total)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <ul className="divide-y divide-border md:hidden">
          {order.items.map((item) => {
            const name = productNameById.get(item.productId) ?? item.productId;
            return (
              <li key={item.productId} className="space-y-1 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {name}
                  </span>
                  <span className="font-semibold text-foreground">
                    {formatMoney(item.lineTotal)}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {formatQuantity(item.quantity)} &times;{" "}
                  {formatMoney(item.unitPrice)}
                </p>
              </li>
            );
          })}
          <li className="flex items-center justify-between bg-muted/40 px-4 py-3 text-sm font-semibold">
            <span>Order total</span>
            <span>{formatMoney(order.total)}</span>
          </li>
        </ul>
      </section>
    </div>
  );
}

