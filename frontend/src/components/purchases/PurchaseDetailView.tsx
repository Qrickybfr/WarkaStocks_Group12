"use client";

import { Package } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { ErrorState } from "@/components/feedback/ErrorState";
import { SuccessMessage } from "@/components/feedback/SuccessMessage";
import { lineTotal, sum } from "@/components/orders/cents";
import { normalizeProductName } from "@/components/products/ProductFormFields";
import {
  CancelOrderDialog,
  ReceiveConfirmDialog,
  getLineRemaining,
  type ReceiveLineSelection,
} from "@/components/purchases/PurchaseActionDialogs";
import { PurchaseDeliveries } from "@/components/purchases/PurchaseDeliveries";
import { PurchaseStatusBadge } from "@/components/purchases/PurchaseStatusBadge";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/errors";
import { formatDate, formatMoney, formatQuantity } from "@/lib/formatters";
import type { PurchaseOrder, Supplier } from "@/types/commerce";
import type { Product } from "@/types/inventory";
import type { Location } from "@/types/platform";

export type PurchaseActionKind = "cancel" | "receive" | "issue" | null;

export interface PurchaseDetailViewProps {
  purchaseOrder?: PurchaseOrder | null;
  supplier?: Supplier | null;
  products?: Product[];
  locations?: Location[];
  isMultiBranch?: boolean;
  canCancel?: boolean;
  canReceive?: boolean;
  isLoading?: boolean;
  loadError?: unknown;
  acting?: PurchaseActionKind;
  onRetry?: () => void;
  onIssue?: () => Promise<void> | void;
  onCancel?: () => Promise<void> | void;
  onReceive?: (
    idempotencyKey: string,
    items: ReceiveLineSelection[],
    note: string,
  ) => Promise<void> | void;
}

export function PurchaseDetailView({
  purchaseOrder = null,
  supplier = null,
  products = [],
  locations = [],
  isMultiBranch = false,
  canCancel = true,
  canReceive = true,
  isLoading = false,
  loadError = null,
  acting = null,
  onRetry,
  onIssue,
  onCancel,
  onReceive,
}: PurchaseDetailViewProps) {
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveIdemKey, setReceiveIdemKey] = useState("");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [localActing, setLocalActing] = useState<PurchaseActionKind>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [stockUpdated, setStockUpdated] = useState(false);
  const actionLockRef = useRef(false);

  const existingNames = useMemo(
    () => new Set(products.map((p) => normalizeProductName(p.name))),
    [products],
  );

  const totals = useMemo(() => {
    if (!purchaseOrder) {
      return { ordered: 0, received: 0, amount: "0.00" };
    }
    let ordered = 0;
    let received = 0;
    const lineTotals: string[] = [];

    for (const item of purchaseOrder.items) {
      ordered += item.quantityOrdered;
      received += item.quantityReceived ?? 0;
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
      <div
        className="space-y-4"
        role="status"
        aria-label="Loading purchase order"
      >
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

  const supplierName =
    purchaseOrder.supplierName ?? supplier?.name ?? purchaseOrder.supplierId;
  const branchName =
    locations.find((l) => l.id === purchaseOrder.locationId)?.name ?? null;
  const currentActing = acting ?? localActing;
  const isBusy = currentActing !== null;
  const branch = isMultiBranch ? branchName : null;
  const isPending =
    purchaseOrder.status === "DRAFT" ||
    purchaseOrder.status === "ISSUED" ||
    purchaseOrder.status === "PENDING";
  const isReceivable =
    purchaseOrder.status === "ISSUED" ||
    purchaseOrder.status === "PARTIALLY_RECEIVED" ||
    purchaseOrder.status === "PENDING";
  const isCancellable =
    isPending &&
    purchaseOrder.items.every((item) => (item.quantityReceived ?? 0) === 0);
  const isDraft = purchaseOrder.status === "DRAFT";

  async function handleConfirmReceive(
    items: ReceiveLineSelection[],
    note: string,
  ) {
    if (actionLockRef.current || isBusy) return;
    actionLockRef.current = true;
    setActionError(null);
    setLocalActing("receive");
    try {
      await onReceive?.(receiveIdemKey, items, note);
      setReceiveOpen(false);
      setStockUpdated(true);
    } catch (error) {
      setActionError(
        error instanceof Error && error.message
          ? error.message
          : getErrorMessage(error),
      );
    } finally {
      actionLockRef.current = false;
      setLocalActing(null);
    }
  }

  async function handleIssue() {
    if (actionLockRef.current || isBusy) return;
    actionLockRef.current = true;
    setActionError(null);
    setLocalActing("issue");
    try {
      await onIssue?.();
    } catch (error) {
      setActionError(
        error instanceof Error && error.message
          ? error.message
          : getErrorMessage(error),
      );
    } finally {
      actionLockRef.current = false;
      setLocalActing(null);
    }
  }

  async function handleConfirmCancel() {
    if (actionLockRef.current || isBusy) return;
    actionLockRef.current = true;
    setActionError(null);
    setLocalActing("cancel");
    try {
      await onCancel?.();
      setCancelOpen(false);
    } catch (error) {
      setActionError(
        error instanceof Error && error.message
          ? error.message
          : getErrorMessage(error),
      );
    } finally {
      actionLockRef.current = false;
      setLocalActing(null);
    }
  }

  return (
    <div className="space-y-5 pb-28 md:pb-0">
      {(stockUpdated || purchaseOrder.status === "RECEIVED") && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
          <SuccessMessage
            message={
              purchaseOrder.receivedAt
                ? `Received on ${formatDate(purchaseOrder.receivedAt)}`
                : "Stock updated"
            }
          />
          <Link
            href="/stock"
            className="inline-flex min-h-11 items-center rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            Go to Stock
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
            </p>
            {supplier?.phone && (
              <p className="text-xs text-muted-foreground">{supplier.phone}</p>
            )}
          </div>

          <div className="space-y-1 text-sm text-muted-foreground sm:text-right">
            <p>Expected: {formatDate(purchaseOrder.expectedAt)}</p>
            {branch && <p>Branch: {branch}</p>}
            <p>
              Received: {formatQuantity(totals.received)} of{" "}
              {formatQuantity(totals.ordered)} units
            </p>
            {purchaseOrder.issuedAt && (
              <p>Issued: {formatDate(purchaseOrder.issuedAt)}</p>
            )}
            {purchaseOrder.createdBy && (
              <p>Created by: {purchaseOrder.createdBy}</p>
            )}
          </div>
        </div>
      </section>

      {actionError && !receiveOpen && !cancelOpen && (
        <ErrorMessage message={actionError} />
      )}

      <section className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-border bg-muted/50 text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Product</th>
                <th className="px-4 py-3 text-right font-medium">Ordered</th>
                <th className="px-4 py-3 text-right font-medium">Received</th>
                <th className="px-4 py-3 text-right font-medium">
                  Outstanding
                </th>
                <th className="px-4 py-3 text-right font-medium">Unit cost</th>
                <th className="px-4 py-3 text-right font-medium">
                  Line total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {purchaseOrder.items.map((item, idx) => {
                const isExisting = existingNames.has(
                  normalizeProductName(item.name),
                );
                const total = lineTotal(item.unitCost, item.quantityOrdered);
                return (
                  <tr key={`${item.name}-${idx}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/20 p-1">
                          {item.imageUrl ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <Package
                              className="size-4 text-muted-foreground"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-foreground">
                              {item.name}
                            </span>
                            {isPending && (
                              <span
                                className={
                                  isExisting
                                    ? "inline-flex rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info"
                                    : "inline-flex rounded-full bg-success-soft px-2 py-0.5 text-[11px] font-semibold text-success"
                                }
                              >
                                {isExisting ? "Existing" : "New"}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {item.sku} • {item.unit}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatQuantity(item.quantityOrdered)} {item.unit}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatQuantity(item.quantityReceived ?? 0)}
                    </td>
                    <td
                      className={
                        getLineRemaining(item) > 0 &&
                        purchaseOrder.status === "PARTIALLY_RECEIVED"
                          ? "px-4 py-3 text-right font-semibold tabular-nums text-warning"
                          : "px-4 py-3 text-right tabular-nums"
                      }
                    >
                      {formatQuantity(getLineRemaining(item))}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatMoney(item.unitCost)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums">
                      {formatMoney(total)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="border-t border-border bg-muted/30">
              <tr>
                <td
                  colSpan={5}
                  className="px-4 py-3 text-right text-sm font-medium text-muted-foreground"
                >
                  Order total
                </td>
                <td className="px-4 py-3 text-right text-base font-semibold tabular-nums text-foreground">
                  {formatMoney(totals.amount)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <PurchaseDeliveries orderId={purchaseOrder.id} />

      {((canCancel && (isCancellable || isDraft)) || (canReceive && isReceivable)) && (
        <div className="fixed inset-x-0 bottom-0 z-20 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-card p-4 shadow-lg md:static md:border-t-0 md:bg-transparent md:p-0 md:shadow-none">
          {canCancel && isDraft && (
            <Link
              href={`/purchases/${purchaseOrder.id}/edit`}
              className="inline-flex min-h-11 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-accent"
            >
              Edit draft
            </Link>
          )}
          {canCancel && isDraft && onIssue && (
            <Button
              type="button"
              disabled={isBusy}
              onClick={() => void handleIssue()}
            >
              {currentActing === "issue" ? "Issuing..." : "Issue"}
            </Button>
          )}
          {canCancel && isCancellable && (
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => {
                setActionError(null);
                setCancelOpen(true);
              }}
              className="text-danger hover:bg-danger-soft"
            >
              Cancel
            </Button>
          )}
          {canReceive && isReceivable && (
            <Button
              type="button"
              disabled={isBusy}
              onClick={() => {
                setActionError(null);
                setReceiveIdemKey(crypto.randomUUID());
                setReceiveOpen(true);
              }}
            >
              Received
            </Button>
          )}
        </div>
      )}

      <ReceiveConfirmDialog
        order={receiveOpen ? purchaseOrder : null}
        products={products}
        branchName={branchName}
        isMultiBranch={isMultiBranch}
        saving={isBusy}
        error={receiveOpen ? actionError : null}
        onClose={() => setReceiveOpen(false)}
        onConfirm={(items, note) => void handleConfirmReceive(items, note)}
      />

      <CancelOrderDialog
        order={cancelOpen ? purchaseOrder : null}
        saving={isBusy}
        error={cancelOpen ? actionError : null}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => void handleConfirmCancel()}
      />
    </div>
  );
}
