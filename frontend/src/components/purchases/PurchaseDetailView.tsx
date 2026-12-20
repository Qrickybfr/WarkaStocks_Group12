"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { ErrorState } from "@/components/feedback/ErrorState";
import { SuccessMessage } from "@/components/feedback/SuccessMessage";
import { lineTotal, sum } from "@/components/orders/cents";
import { PurchaseStatusBadge } from "@/components/purchases/PurchaseStatusBadge";
import {
  ReceiveGoodsForm,
  type ReceiveGoodsPayload,
} from "@/components/purchases/ReceiveGoodsForm";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { getErrorMessage } from "@/lib/errors";
import { formatDate, formatMoney, formatQuantity } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import type { PurchaseOrder, Supplier } from "@/types/commerce";
import type { Product } from "@/types/inventory";
import type { Location } from "@/types/platform";

export type PurchaseActionKind = "issue" | "cancel" | "receive" | null;

export interface PurchaseDetailViewProps {
  purchaseOrder?: PurchaseOrder | null;
  supplier?: Supplier | null;
  products?: Product[];
  locations?: Location[];
  lockedLocationId?: string | null;
  isMultiBranch?: boolean;
  isLoading?: boolean;
  loadError?: unknown;
  acting?: PurchaseActionKind;
  onRetry?: () => void;
  onIssue?: () => Promise<void> | void;
  onCancel?: () => Promise<void> | void;
  onReceive?: (payload: ReceiveGoodsPayload) => Promise<void> | void;
}

export function PurchaseDetailView({
  purchaseOrder = null,
  supplier = null,
  products = [],
  locations = [],
  lockedLocationId = null,
  isMultiBranch = false,
  isLoading = false,
  loadError = null,
  acting = null,
  onRetry,
  onIssue,
  onCancel,
  onReceive,
}: PurchaseDetailViewProps) {
  const [confirmDialog, setConfirmDialog] = useState<"issue" | "cancel" | null>(
    null,
  );
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [localActing, setLocalActing] = useState<PurchaseActionKind>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stockUpdated, setStockUpdated] = useState(false);

  const productNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const product of products) {
      map.set(product.id, product.name);
    }
    return map;
  }, [products]);

  const totals = useMemo(() => {
    if (!purchaseOrder) {
      return { ordered: 0, received: 0, amount: "0.00" };
    }
    let ordered = 0;
    let received = 0;
    const lineTotals: string[] = [];

    for (const item of purchaseOrder.items) {
      ordered += item.quantityOrdered;
      received += item.quantityReceived;
      lineTotals.push(lineTotal(item.unitCost, item.quantityOrdered));
    }

    return {
      ordered,
      received,
      amount: sum(lineTotals),
    };
  }, [purchaseOrder]);

  if (isLoading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading purchase order">
        <div className="h-36 animate-pulse rounded-xl bg-muted" />
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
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

  if (!purchaseOrder) {
    return (
      <div className="rounded-xl border border-border bg-card p-6">
        <EmptyState
          title="Purchase order not found"
          description="The requested purchase order could not be found."
        />
      </div>
    );
  }

  const supplierName = supplier?.name ?? purchaseOrder.supplierId;
  const currentActing = acting ?? localActing;
  const isBusy = currentActing !== null;
  const progressPercent =
    totals.ordered > 0
      ? Math.min(100, Math.round((totals.received / totals.ordered) * 100))
      : 0;

  async function handleConfirmIssue() {
    setActionError(null);
    setLocalActing("issue");
    try {
      await onIssue?.();
      setConfirmDialog(null);
    } catch (error) {
      setActionError(getErrorMessage(error));
      setConfirmDialog(null);
    } finally {
      setLocalActing(null);
    }
  }

  async function handleConfirmCancel() {
    setActionError(null);
    setLocalActing("cancel");
    try {
      await onCancel?.();
      setConfirmDialog(null);
    } catch (error) {
      setActionError(getErrorMessage(error));
      setConfirmDialog(null);
    } finally {
      setLocalActing(null);
    }
  }

  const canIssue = purchaseOrder.status === "DRAFT";
  const canReceive =
    purchaseOrder.status === "ISSUED" ||
    purchaseOrder.status === "PARTIALLY_RECEIVED";
  const canCancel =
    purchaseOrder.status === "DRAFT" ||
    (purchaseOrder.status === "ISSUED" && totals.received === 0);

  return (
    <div className="space-y-5 pb-28 md:pb-0">
      {stockUpdated && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
          <SuccessMessage message="Stock updated" />
          <Link
            href="/stock"
            className="inline-flex min-h-11 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            View stock
          </Link>
        </div>
      )}

      <section className="rounded-xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold text-foreground">
                {purchaseOrder.poNo}
              </h2>
              <PurchaseStatusBadge status={purchaseOrder.status} />
            </div>
            <p className="mt-1 text-sm font-medium text-foreground">
              {supplierName}
              {supplier?.phone ? ` · ${supplier.phone}` : ""}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Expected delivery: {formatDate(purchaseOrder.expectedAt)}
            </p>
          </div>

          {(canIssue || canReceive || canCancel) && (
            <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-card p-4 shadow-lg md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none">
              {canCancel && (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isBusy}
                  onClick={() => setConfirmDialog("cancel")}
                >
                  {currentActing === "cancel" ? "Saving..." : "Cancel order"}
                </Button>
              )}

              {canIssue && (
                <Button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setConfirmDialog("issue")}
                >
                  {currentActing === "issue" ? "Saving..." : "Issue order"}
                </Button>
              )}

              {canReceive && (
                <Button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setReceiveOpen(true)}
                >
                  {currentActing === "receive"
                    ? "Saving..."
                    : purchaseOrder.status === "PARTIALLY_RECEIVED"
                      ? "Receive remaining goods"
                      : "Receive goods"}
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Receiving progress</span>
            <span className="font-medium text-foreground">
              {formatQuantity(totals.received)} of {formatQuantity(totals.ordered)}{" "}
              received
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                progressPercent === 100 ? "bg-success" : "bg-primary",
              )}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {purchaseOrder.status === "PARTIALLY_RECEIVED" && (
          <p className="mt-3 text-xs text-muted-foreground">
            An order cannot be cancelled after goods were received.
          </p>
        )}
      </section>

      {actionError && <ErrorMessage message={actionError} />}

      <section className="rounded-xl border border-border bg-card shadow-xs">
        <div className="border-b border-border px-5 py-3.5">
          <h3 className="text-sm font-semibold text-foreground">Order items</h3>
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-medium">Product</th>
                <th className="px-4 py-3 font-medium">Ordered</th>
                <th className="px-4 py-3 font-medium">Received</th>
                <th className="px-4 py-3 font-medium">Remaining</th>
                <th className="px-4 py-3 font-medium">Unit cost</th>
                <th className="px-5 py-3 text-right font-medium">Line total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {purchaseOrder.items.map((item) => {
                const name = productNameById.get(item.productId) ?? item.productId;
                const remaining = Math.max(
                  0,
                  item.quantityOrdered - item.quantityReceived,
                );
                const total = lineTotal(item.unitCost, item.quantityOrdered);

                return (
                  <tr key={item.productId} className="hover:bg-muted/40">
                    <td className="px-5 py-3 font-medium">{name}</td>
                    <td className="px-4 py-3">
                      {formatQuantity(item.quantityOrdered)}
                    </td>
                    <td className="px-4 py-3">
                      {formatQuantity(item.quantityReceived)}
                    </td>
                    <td className="px-4 py-3">{formatQuantity(remaining)}</td>
                    <td className="px-4 py-3">{formatMoney(item.unitCost)}</td>
                    <td className="px-5 py-3 text-right font-semibold">
                      {formatMoney(total)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-border bg-muted/40">
              <tr>
                <td colSpan={5} className="px-5 py-3 text-right font-semibold">
                  Order total
                </td>
                <td className="px-5 py-3 text-right font-semibold">
                  {formatMoney(totals.amount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <ul className="divide-y divide-border md:hidden">
          {purchaseOrder.items.map((item) => {
            const name = productNameById.get(item.productId) ?? item.productId;
            const remaining = Math.max(
              0,
              item.quantityOrdered - item.quantityReceived,
            );
            const total = lineTotal(item.unitCost, item.quantityOrdered);

            return (
              <li key={item.productId} className="space-y-1.5 p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {name}
                  </span>
                  <span className="font-semibold text-foreground">
                    {formatMoney(total)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
                  <span>Ordered: {formatQuantity(item.quantityOrdered)}</span>
                  <span>Received: {formatQuantity(item.quantityReceived)}</span>
                  <span>Remaining: {formatQuantity(remaining)}</span>
                  <span>Unit cost: {formatMoney(item.unitCost)}</span>
                </div>
              </li>
            );
          })}
          <li className="flex items-center justify-between bg-muted/40 px-4 py-3 text-sm font-semibold">
            <span>Order total</span>
            <span>{formatMoney(totals.amount)}</span>
          </li>
        </ul>
      </section>

      <Dialog
        open={confirmDialog === "issue"}
        onOpenChange={(open) => !open && setConfirmDialog(null)}
        title="Issue purchase order"
        description={`Issue this order to ${supplierName}?`}
      >
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmDialog(null)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isBusy}
            onClick={() => void handleConfirmIssue()}
          >
            {currentActing === "issue" ? "Saving..." : "Issue order"}
          </Button>
        </div>
      </Dialog>

      <Dialog
        open={confirmDialog === "cancel"}
        onOpenChange={(open) => !open && setConfirmDialog(null)}
        title="Cancel purchase order"
        description="Cancel this order? This cannot be undone."
      >
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmDialog(null)}
          >
            Keep order
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={isBusy}
            onClick={() => void handleConfirmCancel()}
          >
            {currentActing === "cancel" ? "Saving..." : "Cancel order"}
          </Button>
        </div>
      </Dialog>

      <ReceiveGoodsForm
        open={receiveOpen}
        onOpenChange={setReceiveOpen}
        items={purchaseOrder.items}
        products={products}
        locations={locations}
        lockedLocationId={lockedLocationId}
        isMultiBranch={isMultiBranch}
        saving={currentActing === "receive"}
        onReceive={onReceive}
        onSuccess={() => setStockUpdated(true)}
      />
    </div>
  );
}

