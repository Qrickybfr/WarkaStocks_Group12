"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Check,
  FileText,
  PackagePlus,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { getErrorMessage } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/formatters";
import { useSuppliers } from "@/lib/hooks/commerce/use-purchases";
import {
  useApproveRestockSuggestion,
  useDismissRestockSuggestion,
  useDismissedRestockSuggestions,
  useLatestRestockRun,
  useRestockSuggestions,
  useRestoreRestockSuggestion,
  useRunRestock,
  type RestockDismissalItem,
  type RestockSuggestionItem,
} from "@/lib/hooks/commerce/use-restock";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import type { Role } from "@/types/platform";

interface RestockPageProps {
  role: Role;
}

export function RestockPage({ role }: RestockPageProps) {
  const [view, setView] = useState<"open" | "dismissed">("open");
  const suggestionsQuery = useRestockSuggestions();
  const dismissalsQuery = useDismissedRestockSuggestions(view === "dismissed");
  const approveMutation = useApproveRestockSuggestion();
  const dismissMutation = useDismissRestockSuggestion();
  const restoreMutation = useRestoreRestockSuggestion();
  const suppliersQuery = useSuppliers();
  const { branches, mode, defaultBranchId, currentBranchId } = useBranches();

  const suppliers = suppliersQuery.data ?? [];
  const openCards = suggestionsQuery.data?.items ?? [];
  const dismissedCards = dismissalsQuery.data?.items ?? [];
  const dismissedCount =
    suggestionsQuery.data?.dismissedCount ?? dismissedCards.length;

  const latestRunQuery = useLatestRestockRun();
  const runMutation = useRunRestock();
  const [branchId, setBranchId] = useState("");

  const approvingRef = useRef(false);
  const [approvalId, setApprovalId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [quantityOverride, setQuantityOverride] = useState("");
  const [dismissalId, setDismissalId] = useState("");
  const [dismissReason, setDismissReason] = useState("");
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const canApprove = role === "BUSINESS_ADMIN";

  async function runNow() {
    setActionError("");
    try {
      const run = await runMutation.mutateAsync();
      setMessage(
        `Forecast saved: ${run.productsEvaluated} products checked, ${run.recommendedCount} to reorder.`,
      );
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  async function approve(item: RestockSuggestionItem) {
    if (approvingRef.current || approveMutation.isPending) return;
    setActionError("");

    const chosenSupplier = suppliers.find((s) => s.id === supplierId);
    if (!chosenSupplier) {
      setActionError("Choose a supplier before approving.");
      return;
    }

    const parsedOverride = Number(quantityOverride);
    const qtyToOrder =
      quantityOverride.trim() && Number.isFinite(parsedOverride) && parsedOverride > 0
        ? Math.floor(parsedOverride)
        : item.suggestedQty;

    if (qtyToOrder <= 0) {
      setActionError("Enter a positive order quantity.");
      return;
    }

    approvingRef.current = true;
    try {
      const po = await approveMutation.mutateAsync({
        productId: item.productId,
        supplierId: chosenSupplier.id,
        locationId: branchId || currentBranchId || defaultBranchId || null,
        quantity: qtyToOrder,
      });

      setApprovalId("");
      setSupplierId("");
      setQuantityOverride("");
      setMessage(
        `Draft purchase order ${po.poNo ?? po.poNumber} created for ${item.productName}.`,
      );
    } catch (err) {
      setActionError(getErrorMessage(err));
      void suggestionsQuery.refetch();
    } finally {
      approvingRef.current = false;
    }
  }

  async function dismiss(item: RestockSuggestionItem) {
    setActionError("");

    if (!dismissReason.trim()) {
      setActionError("Enter a reason for dismissing this recommendation.");
      return;
    }

    try {
      await dismissMutation.mutateAsync({
        productId: item.productId,
        reason: dismissReason.trim(),
      });
      setDismissalId("");
      setDismissReason("");
      setMessage(`${item.productName} recommendation dismissed.`);
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  async function restore(item: RestockDismissalItem) {
    setActionError("");

    try {
      await restoreMutation.mutateAsync({ productId: item.productId });
      setMessage(`${item.productName} restored to open recommendations.`);
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  }

  function switchView(nextView: "open" | "dismissed") {
    setView(nextView);
    setActionError("");
    setApprovalId("");
    setDismissalId("");
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <PackagePlus className="size-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Restock</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Products at their reorder point, with enough suggested to cover
            delivery time plus 7 days of average sales.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {latestRunQuery.data
              ? `Last forecast: ${formatDateTime(latestRunQuery.data.createdAt)}, ${latestRunQuery.data.productsEvaluated} products checked, ${latestRunQuery.data.recommendedCount} to reorder.`
              : "The forecast runs every night."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canApprove && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={runMutation.isPending}
              onClick={() => void runNow()}
            >
              <RotateCcw className="size-4" />
              {runMutation.isPending ? "Running..." : "Run forecast now"}
            </Button>
          )}
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Restock views">
          <Button
            type="button"
            role="tab"
            aria-selected={view === "open"}
            variant={view === "open" ? "default" : "outline"}
            size="sm"
            onClick={() => switchView("open")}
          >
            Open ({openCards.length})
          </Button>
          <Button
            type="button"
            role="tab"
            aria-selected={view === "dismissed"}
            variant={view === "dismissed" ? "default" : "outline"}
            size="sm"
            onClick={() => switchView("dismissed")}
          >
            Dismissed ({dismissedCount})
          </Button>
        </div>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="flex items-center justify-between rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800"
        >
          <span>{message}</span>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => setMessage("")}
          >
            Dismiss
          </button>
        </div>
      )}

      {actionError && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          {actionError}
        </p>
      )}

      {view === "dismissed" ? (
        dismissalsQuery.isLoading ? (
          <LoadingState message="Loading dismissed recommendations..." />
        ) : dismissalsQuery.isError ? (
          <ErrorState
            title="Unable to load dismissed recommendations"
            description={getErrorMessage(dismissalsQuery.error)}
            onRetry={() => void dismissalsQuery.refetch()}
          />
        ) : dismissedCards.length === 0 ? (
          <EmptyState
            title="No dismissed recommendations"
            description="Dismissed restock recommendations will appear here so you can restore them."
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {dismissedCards.map((item) => (
              <article key={item.id} className="rounded-xl border bg-card p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold">{item.productName}</h2>
                    <p className="text-xs text-muted-foreground">{item.sku}</p>
                  </div>
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium">
                    Dismissed
                  </span>
                </div>

                <p className="mt-3 text-sm text-muted-foreground">
                  Reason: {item.reason}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  Dismissed by {item.dismissedByName} on{" "}
                  {formatDate(item.dismissedAt)}
                </p>

                {canApprove && (
                  <div className="mt-4 border-t pt-4">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      disabled={restoreMutation.isPending}
                      onClick={() => void restore(item)}
                    >
                      <Undo2 className="size-4" />
                      Restore
                    </Button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )
      ) : suggestionsQuery.isLoading ? (
        <LoadingState message="Loading restock recommendations..." />
      ) : suggestionsQuery.isError ? (
        <ErrorState
          title="Unable to load restock recommendations"
          description={getErrorMessage(suggestionsQuery.error)}
          onRetry={() => void suggestionsQuery.refetch()}
        />
      ) : openCards.length === 0 ? (
        <EmptyState
          title="No restock recommendations"
          description="All current recommendations have been reviewed."
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => void suggestionsQuery.refetch()}
            >
              <RotateCcw className="size-4" />
              Refresh
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {openCards.map((item) => {
            const approving = approvalId === item.id;
            const dismissing = dismissalId === item.id;
            const existingDraftPo = item.existingDraftPo ?? null;

            return (
              <article key={item.id} className="rounded-xl border bg-card p-5">
                {item.insufficientHistory ? (
                  <div className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-amber-800">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    <div>
                      <p className="text-sm font-medium">Insufficient history</p>
                      <p className="mt-1 text-xs">
                        {item.daysOfHistory} of 28 days of sales recorded.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mb-4 flex items-center justify-between">
                    <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800">
                      Forecast available
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {item.avgDailySales.toFixed(2)} / day
                    </span>
                  </div>
                )}

                <h2 className="font-semibold">{item.productName}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {item.reason}
                </p>

                <p className="mt-2 text-xs text-muted-foreground">
                  Reorder point {item.reorderPoint}
                  {item.reorderMode === "AUTO"
                    ? ` (calculated, including ${item.safetyStock} safety stock)`
                    : " (set by you)"}
                </p>

                {existingDraftPo && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                    <span className="flex items-center gap-1.5 font-medium">
                      <FileText className="size-3.5 shrink-0" />
                      Draft PO {existingDraftPo.poNo ?? existingDraftPo.poNumber} already exists
                    </span>
                    <Link
                      href={`/purchases/${existingDraftPo.id}`}
                      className="shrink-0 font-semibold underline"
                    >
                      View
                    </Link>
                  </div>
                )}

                <div className="mt-5 grid grid-cols-3 gap-2">
                  <div className="rounded-lg bg-muted/50 p-2.5">
                    <p className="text-xs text-muted-foreground">On hand</p>
                    <p className="mt-1 text-base font-bold tabular-nums">
                      {item.onHand}
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-2.5">
                    <p className="text-xs text-muted-foreground">On order</p>
                    <p className="mt-1 text-base font-bold tabular-nums">
                      {item.onOrder}
                    </p>
                  </div>
                  <div className="rounded-lg bg-muted/50 p-2.5">
                    <p className="text-xs text-muted-foreground">Suggested</p>
                    <p className="mt-1 text-base font-bold tabular-nums">
                      {item.insufficientHistory ? "—" : item.suggestedQty}
                    </p>
                  </div>
                </div>

                {canApprove && (
                  <div className="mt-5 space-y-3 border-t pt-4">
                    {approving && !existingDraftPo ? (
                      <div className="space-y-3">
                        <label className="block text-sm font-medium">
                          Supplier
                        </label>
                        <Select
                          value={supplierId}
                          onValueChange={setSupplierId}
                          aria-label="Supplier"
                          disabled={suppliers.length === 0}
                        >
                          <option value="">Choose supplier</option>
                          {suppliers.map((supplier) => (
                            <option key={supplier.id} value={supplier.id}>
                              {supplier.name}
                            </option>
                          ))}
                        </Select>
                        {mode === "multi" && (
                          <Select
                            value={branchId || currentBranchId || defaultBranchId || ""}
                            onValueChange={setBranchId}
                            aria-label="Deliver to branch"
                            options={branches.map((branch) => ({
                              value: branch.id,
                              label: `Deliver to ${branch.name}`,
                            }))}
                          />
                        )}
                        {suppliers.length === 0 && (
                          <p className="text-xs text-muted-foreground">
                            No suppliers available yet. Add a supplier when creating a purchase order first.
                          </p>
                        )}
                        {item.insufficientHistory && (
                          <div className="space-y-1">
                            <label
                              htmlFor={`qty-${item.id}`}
                              className="block text-sm font-medium"
                            >
                              Quantity
                            </label>
                            <Input
                              id={`qty-${item.id}`}
                              type="number"
                              min={1}
                              value={quantityOverride}
                              onChange={(event) =>
                                setQuantityOverride(event.target.value)
                              }
                              placeholder="Enter quantity to order"
                            />
                          </div>
                        )}
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            className="flex-1"
                            disabled={approveMutation.isPending || suppliers.length === 0}
                            onClick={() => void approve(item)}
                          >
                            <Check className="size-4" />
                            {approveMutation.isPending
                              ? "Creating..."
                              : "Create draft PO"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label="Cancel approval"
                            onClick={() => {
                              setApprovalId("");
                              setSupplierId("");
                              setQuantityOverride("");
                              setActionError("");
                            }}
                          >
                            <X className="size-4" />
                          </Button>
                        </div>
                      </div>
                    ) : dismissing ? (
                      <div className="space-y-3">
                        <label
                          htmlFor={`dismiss-${item.id}`}
                          className="block text-sm font-medium"
                        >
                          Dismissal reason
                        </label>
                        <Input
                          id={`dismiss-${item.id}`}
                          value={dismissReason}
                          onChange={(event) =>
                            setDismissReason(event.target.value)
                          }
                          placeholder="Why is this being dismissed?"
                        />
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="destructive"
                            className="flex-1"
                            disabled={dismissMutation.isPending}
                            onClick={() => void dismiss(item)}
                          >
                            Dismiss
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label="Cancel dismissal"
                            onClick={() => {
                              setDismissalId("");
                              setDismissReason("");
                              setActionError("");
                            }}
                          >
                            <X className="size-4" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          className="flex-1"
                          disabled={Boolean(existingDraftPo)}
                          onClick={() => {
                            setDismissalId("");
                            setDismissReason("");
                            setSupplierId("");
                            setActionError("");
                            setApprovalId(item.id);
                            setQuantityOverride(
                              item.suggestedQty > 0
                                ? String(item.suggestedQty)
                                : "",
                            );
                          }}
                        >
                          {existingDraftPo ? "Draft exists" : "Approve"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="flex-1"
                          onClick={() => {
                            setApprovalId("");
                            setSupplierId("");
                            setQuantityOverride("");
                            setDismissReason("");
                            setActionError("");
                            setDismissalId(item.id);
                          }}
                        >
                          Dismiss
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
