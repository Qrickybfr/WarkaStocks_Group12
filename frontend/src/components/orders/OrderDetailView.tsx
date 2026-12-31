"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { ErrorState } from "@/components/feedback/ErrorState";
import { SuccessMessage } from "@/components/feedback/SuccessMessage";
import { OrderStatusBadge } from "@/components/orders/OrderStatusBadge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";
import {
  formatDateTime,
  formatMoney,
  formatQuantity,
} from "@/lib/formatters";
import type { Customer, SalesOrder } from "@/types/commerce";
import type { Product } from "@/types/inventory";

const STEPS = [
  { field: "confirmedAt", label: "Confirmed" },
  { field: "completedAt", label: "Completed" },
  { field: "cancelledAt", label: "Cancelled" },
] as const;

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
  onConfirmOrder?: () => Promise<void> | void;
  onMarkComplete?: () => Promise<void> | void;
  onCancelOrder?: () => Promise<void> | void;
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
  onConfirmOrder,
  onMarkComplete,
  onCancelOrder,
}: OrderDetailViewProps) {
  const [submitting, setSubmitting] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const actionLockRef = useRef(false);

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

  async function runAction(
    action: (() => Promise<void> | void) | undefined,
    message: string,
  ) {
    if (actionLockRef.current || saving || submitting) return;
    actionLockRef.current = true;
    setActionError(null);
    setStatusMessage(null);
    setSubmitting(true);
    try {
      await action?.();
      setStatusMessage(message);
    } catch (err) {
      setActionError(
        err instanceof Error && err.message
          ? err.message
          : getErrorMessage(err),
      );
    } finally {
      setConfirmCancelOpen(false);
      actionLockRef.current = false;
      setSubmitting(false);
    }
  }

  const isBusy = saving || submitting;
  const contactLines = [
    customer?.phone,
    customer?.email,
    customer?.address,
  ].filter(Boolean);
  const isPending = order.status === "PENDING";
  const canConfirm = !readOnly && isPending;
  const canComplete = !readOnly && order.status === "CONFIRMED";
  const canCancel =
    !readOnly && (order.status === "PENDING" || order.status === "CONFIRMED");

  return (
    <div className="space-y-5">
      {statusMessage && <SuccessMessage message={statusMessage} />}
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
                <span className="text-muted-foreground">Walk-in</span>
              )}
            </p>

            {contactLines.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {contactLines.join(" · ")}
              </p>
            )}

            <p className="text-xs text-muted-foreground">
              Date: {formatDateTime(order.createdAt)}
            </p>
            {order.soldBy && (
              <p className="text-xs text-muted-foreground">
                Sold by:{" "}
                <span className="font-medium text-foreground">{order.soldBy}</span>
              </p>
            )}
            {STEPS.map(({ field, label }) =>
              order[field] ? (
                <p key={field} className="text-xs text-muted-foreground">
                  {label}: {formatDateTime(order[field])}
                </p>
              ) : null,
            )}
            {branchName && (
              <p className="text-xs text-muted-foreground">
                Branch: <span className="font-medium text-foreground">{branchName}</span>
              </p>
            )}
          </div>

          {(canConfirm || canComplete || canCancel) && (
            <div className="flex flex-wrap items-center gap-2">
              {canCancel && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isBusy}
                  onClick={() => setConfirmCancelOpen(true)}
                  className="border-destructive/40 text-destructive hover:bg-destructive/10"
                >
                  Cancel order
                </Button>
              )}
              {canConfirm && (
                <>
                  <Link
                    href={`/orders/${order.id}/edit`}
                    className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent"
                  >
                    Edit order
                  </Link>
                  <Button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void runAction(
                        onConfirmOrder,
                        "Order confirmed and stock taken.",
                      )
                    }
                  >
                    {isBusy ? "Saving..." : "Confirm order"}
                  </Button>
                </>
              )}
              {canComplete && (
                <Button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    void runAction(onMarkComplete, "Order marked as completed.")
                  }
                >
                  {isBusy ? "Saving..." : "Mark complete"}
                </Button>
              )}
            </div>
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
                  item.productName ??
                  productNameById.get(item.productId) ??
                  item.productId;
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
            const name = item.productName ??
                  productNameById.get(item.productId) ??
                  item.productId;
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

      <Dialog
        open={confirmCancelOpen}
        onOpenChange={setConfirmCancelOpen}
        title="Cancel this order?"
        description={
          isPending
            ? `Cancel ${order.orderNo}? No stock was taken for it.`
            : `Cancel ${order.orderNo} and restore its items back to stock?`
        }
      >
        <div className="mt-4 flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isBusy}
            onClick={() => setConfirmCancelOpen(false)}
          >
            Keep order
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isBusy}
            onClick={() =>
              void runAction(
                onCancelOrder,
                isPending
                  ? "Order cancelled."
                  : "Order cancelled and stock restored.",
              )
            }
          >
            {isBusy ? "Cancelling..." : "Cancel order"}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

