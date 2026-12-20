"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  PackagePlus,
  RotateCcw,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LoadingState } from "@/components/feedback/LoadingState";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import type { RestockRecommendation } from "@/types/inventory";
import type { Role } from "@/types/platform";

interface RestockPageProps {
  role: Role;
}

interface RestockCard {
  recommendation: RestockRecommendation;
  productName: string;
  unit: string;
  totalStock: number;
  dailySales: number;
  insufficientHistory: boolean;
}

const SUPPLIERS: { id: string; name: string }[] = [];

const FORECAST_DATA: { week: string; forecast: number; stock: number }[] = [];

export function RestockPage({ role }: RestockPageProps) {
  const {
    products,
    isLoading,
    error,
    getTotalStock,
    retry,
  } = useProducts();

  const [cards, setCards] = useState<RestockCard[]>([]);
  const [approvalId, setApprovalId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [dismissalId, setDismissalId] = useState("");
  const [dismissReason, setDismissReason] = useState("");
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");

  const canApprove = role === "STOREKEEPER";
  const openCards = cards.filter(
    (card) => card.recommendation.status === "OPEN"
  );

  function approve(card: RestockCard) {
    setActionError("");

    if (!supplierId) {
      setActionError("Choose a supplier before approving.");
      return;
    }

    setCards((current) =>
      current.map((item) =>
        item.recommendation.id === card.recommendation.id
          ? {
              ...item,
              recommendation: {
                ...item.recommendation,
                status: "APPROVED",
                poId: `PO-${Date.now()}`,
              },
            }
          : item
      )
    );
    setApprovalId("");
    setSupplierId("");
    setMessage(
      `Draft purchase order created for ${card.productName}.`
    );
  }

  function dismiss(card: RestockCard) {
    setActionError("");

    if (!dismissReason.trim()) {
      setActionError("Enter a reason for dismissing this recommendation.");
      return;
    }

    setCards((current) =>
      current.map((item) =>
        item.recommendation.id === card.recommendation.id
          ? {
              ...item,
              recommendation: {
                ...item.recommendation,
                status: "DISMISSED",
                reason: dismissReason.trim(),
              },
            }
          : item
      )
    );
    setDismissalId("");
    setDismissReason("");
    setMessage(`${card.productName} recommendation dismissed.`);
  }

  const syncedCards = cards.map((card) => {
    const product = products.find(
      (item) => item.id === card.recommendation.productId
    );

    if (!product) return card;

    return {
      ...card,
      productName: product.name,
      unit: product.unit,
      totalStock: getTotalStock(product.id),
    };
  });

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <PackagePlus className="size-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Restock</h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Review products recommended for replenishment.
          </p>
        </div>

        <span className="w-fit rounded-full bg-secondary px-3 py-1 text-xs font-medium">
          {openCards.length} open recommendations
        </span>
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

      {isLoading ? (
        <LoadingState message="Loading restock recommendations..." />
      ) : error ? (
        <ErrorState
          title="Unable to load restock recommendations"
          description={error}
          onRetry={retry}
        />
      ) : openCards.length === 0 ? (
        <EmptyState
          title="No restock recommendations"
          description="All current recommendations have been reviewed."
          action={
            <Button
              type="button"
              variant="outline"
              onClick={() => setCards((current) => [...current])}
            >
              <RotateCcw className="size-4" />
              Refresh
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            {syncedCards
              .filter((card) => card.recommendation.status === "OPEN")
              .map((card) => {
                const recommendationId = card.recommendation.id;
                const approving = approvalId === recommendationId;
                const dismissing = dismissalId === recommendationId;

                return (
                  <article
                    key={recommendationId}
                    className="rounded-xl border bg-card p-5"
                  >
                    {card.insufficientHistory ? (
                      <div className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-amber-800">
                        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                        <div>
                          <p className="text-sm font-medium">
                            Not enough sales history
                          </p>
                          <p className="mt-1 text-xs">
                            This forecast is not reliable yet.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="mb-4 flex items-center justify-between">
                        <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-800">
                          Forecast available
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {card.dailySales.toFixed(1)} / day
                        </span>
                      </div>
                    )}

                    <h2 className="font-semibold">{card.productName}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {card.recommendation.reason}
                    </p>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-lg bg-muted/50 p-3">
                        <p className="text-xs text-muted-foreground">On hand</p>
                        <p className="mt-1 text-lg font-bold tabular-nums">
                          {card.totalStock} {card.unit}
                        </p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-3">
                        <p className="text-xs text-muted-foreground">
                          Suggested quantity
                        </p>
                        <p className="mt-1 text-lg font-bold tabular-nums">
                          {card.recommendation.suggestedQty} {card.unit}
                        </p>
                      </div>
                    </div>

                    {canApprove && (
                      <div className="mt-5 space-y-3 border-t pt-4">
                        {approving ? (
                          <div className="space-y-3">
                            <label className="block text-sm font-medium">
                              Supplier
                            </label>
                            <select
                              value={supplierId}
                              onChange={(event) =>
                                setSupplierId(event.target.value)
                              }
                              className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm"
                            >
                              <option value="">Choose supplier</option>
                              {SUPPLIERS.map((supplier) => (
                                <option
                                  key={supplier.id}
                                  value={supplier.id}
                                >
                                  {supplier.name}
                                </option>
                              ))}
                            </select>
                            <div className="flex gap-2">
                              <Button
                                type="button"
                                className="flex-1"
                                onClick={() => approve(card)}
                              >
                                <Check className="size-4" />
                                Create draft PO
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label="Cancel approval"
                                onClick={() => {
                                  setApprovalId("");
                                  setSupplierId("");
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
                              htmlFor={`dismiss-${recommendationId}`}
                              className="block text-sm font-medium"
                            >
                              Dismissal reason
                            </label>
                            <Input
                              id={`dismiss-${recommendationId}`}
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
                                onClick={() => dismiss(card)}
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
                              onClick={() => setApprovalId(recommendationId)}
                            >
                              Approve
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              className="flex-1"
                              onClick={() => setDismissalId(recommendationId)}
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

          <section className="rounded-xl border bg-card p-4 md:p-5">
            <div>
              <h2 className="font-semibold">Weekly forecast</h2>
              <p className="text-sm text-muted-foreground">
                Forecast demand compared with projected stock.
              </p>
            </div>

            <div className="mt-5 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={FORECAST_DATA}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="week" />
                  <YAxis />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="forecast"
                    stroke="#2563eb"
                    fill="#93c5fd"
                    fillOpacity={0.45}
                  />
                  <Area
                    type="monotone"
                    dataKey="stock"
                    stroke="#16a34a"
                    fill="#86efac"
                    fillOpacity={0.25}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}

    </div>
  );
}
