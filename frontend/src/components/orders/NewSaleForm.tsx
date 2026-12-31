"use client";

import { useMemo, useRef, useState } from "react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { SuccessMessage } from "@/components/feedback/SuccessMessage";
import { lineTotal, sum } from "@/components/orders/cents";
import { CustomerPicker } from "@/components/orders/CustomerPicker";
import { ProductSearch } from "@/components/orders/ProductSearch";
import { SaleLines, type SaleLineItem } from "@/components/orders/SaleLines";
import { SaleSummary } from "@/components/orders/SaleSummary";
import { Button } from "@/components/ui/button";
import { getErrorMessage, isInsufficientStock } from "@/lib/errors";
import type { Customer, SalesOrder } from "@/types/commerce";
import type { Product, StockLevel } from "@/types/inventory";
import type { Location } from "@/types/platform";

export interface NewSalePayload {
  locationId: string;
  customerId: string | null;
  idempotencyKey: string;
  /** PENDING keeps the order open for changes and takes no stock. */
  status: "PENDING" | "CONFIRMED";
  items: { productId: string; quantity: number }[];
}

export interface NewSaleFormProps {
  products?: Product[];
  customers?: Customer[];
  locations?: Location[];
  lockedLocationId?: string | null;
  isMultiBranch?: boolean;
  stock?: StockLevel[];
  isLoading?: boolean;
  loadError?: unknown;
  saving?: boolean;
  /** A pending order to change; saving it does not confirm it. */
  editingOrder?: SalesOrder | null;
  onConfirm?: (payload: NewSalePayload) => Promise<void> | void;
  onSearch?: (text: string) => void;
  onCreateCustomer?: (input: {
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
  }) => Promise<Customer> | Customer;
}

export function NewSaleForm({
  products = [],
  customers = [],
  locations = [],
  lockedLocationId = null,
  isMultiBranch = false,
  stock = [],
  isLoading = false,
  loadError = null,
  saving = false,
  editingOrder = null,
  onConfirm,
  onSearch,
  onCreateCustomer,
}: NewSaleFormProps) {
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const [selectedLocationId, setSelectedLocationId] = useState(
    editingOrder?.locationId ?? "",
  );
  const [customerId, setCustomerId] = useState<string | null>(
    editingOrder?.customerId ?? null,
  );
  const [lines, setLines] = useState<SaleLineItem[]>(() =>
    (editingOrder?.items ?? []).flatMap((item) => {
      const product = products.find((p) => p.id === item.productId);
      return product ? [{ product, quantity: item.quantity }] : [];
    }),
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [stockOverrides, setStockOverrides] = useState<Record<string, number>>(
    {},
  );
  const [savedStatus, setSavedStatus] = useState<
    NewSalePayload["status"] | null
  >(null);
  const confirmLockRef = useRef(false);

  const effectiveLocationId =
    lockedLocationId ??
    (selectedLocationId && locations.some((l) => l.id === selectedLocationId)
      ? selectedLocationId
      : (locations[0]?.id ?? ""));

  const availableByProductId = useMemo(() => {
    const map: Record<string, number> = {};
    for (const entry of stock) {
      if (entry.locationId === effectiveLocationId) {
        map[entry.productId] = entry.quantity;
      }
    }
    return { ...map, ...stockOverrides };
  }, [stock, effectiveLocationId, stockOverrides]);

  const hasOverStockLine = useMemo(
    () =>
      lines.some(
        (line) => line.quantity > (availableByProductId[line.product.id] ?? 0),
      ),
    [lines, availableByProductId],
  );

  const itemCount = useMemo(
    () => lines.reduce((acc, line) => acc + line.quantity, 0),
    [lines],
  );

  const total = useMemo(
    () =>
      sum(
        lines.map((line) => lineTotal(line.product.price, line.quantity)),
      ),
    [lines],
  );

  function handleAddProduct(product: Product) {
    setSavedStatus(null);
    setSubmitError(null);
    setLines((prev) => {
      const existing = prev.find((item) => item.product.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.product.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  function handleChangeQuantity(productId: string, quantity: number) {
    const safeQty = Math.max(1, Math.trunc(quantity));
    setSubmitError(null);
    setLines((prev) =>
      prev.map((item) =>
        item.product.id === productId ? { ...item, quantity: safeQty } : item,
      ),
    );
  }

  function handleRemoveLine(productId: string) {
    setSubmitError(null);
    setLines((prev) => prev.filter((item) => item.product.id !== productId));
  }

  function handleStartNewSale() {
    setLines([]);
    setCustomerId(null);
    setSubmitError(null);
    setStockOverrides({});
    setSavedStatus(null);
    setIdempotencyKey(crypto.randomUUID());
  }

  async function handleSave(status: NewSalePayload["status"]) {
    if (
      lines.length === 0 ||
      (status === "CONFIRMED" && hasOverStockLine) ||
      submitting ||
      saving ||
      confirmLockRef.current
    ) {
      return;
    }

    confirmLockRef.current = true;
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onConfirm?.({
        locationId: effectiveLocationId,
        customerId,
        idempotencyKey,
        status,
        items: lines.map((line) => ({
          productId: line.product.id,
          quantity: line.quantity,
        })),
      });
      if (editingOrder) return;
      setLines([]);
      setCustomerId(null);
      setStockOverrides({});
      setSavedStatus(status);
      setIdempotencyKey(crypto.randomUUID());
    } catch (error) {
      const stockDetails = isInsufficientStock(error);
      if (stockDetails && stockDetails.length > 0) {
        const nextOverrides: Record<string, number> = {};
        const detailParts: string[] = [];
        for (const detail of stockDetails) {
          nextOverrides[detail.productId] = detail.available;
          const prodName =
            products.find((p) => p.id === detail.productId)?.name ??
            "Product";
          detailParts.push(
            `${prodName}: ${detail.available} available, ${detail.requested} requested`,
          );
        }
        setStockOverrides((prev) => ({ ...prev, ...nextOverrides }));
        setSubmitError(`Insufficient stock (${detailParts.join("; ")}).`);
      } else {
        setSubmitError(
          error instanceof Error && error.message
            ? error.message
            : getErrorMessage(error),
        );
      }
    } finally {
      confirmLockRef.current = false;
      setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <ErrorState
        description={
          typeof loadError === "string"
            ? loadError
            : getErrorMessage(loadError)
        }
      />
    );
  }

  if (isLoading) {
    return <LoadingState message="Loading products and stock..." />;
  }

  return (
    <div className="space-y-4 pb-60 lg:pb-0">
      {savedStatus && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
          <SuccessMessage
            message={
              savedStatus === "CONFIRMED"
                ? "Sale confirmed successfully."
                : "Order saved as pending. Stock is taken when you confirm it."
            }
          />
          <Button type="button" variant="outline" onClick={handleStartNewSale}>
            New sale
          </Button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-start">
        <div className="space-y-4">
          <ProductSearch
            products={products}
            stock={stock}
            locationId={effectiveLocationId}
            isLoading={isLoading}
            onAddProduct={handleAddProduct}
            onSearch={onSearch}
          />

          <SaleLines
            lines={lines}
            availableByProductId={availableByProductId}
            onChangeQuantity={handleChangeQuantity}
            onRemove={handleRemoveLine}
          />
        </div>

        <div className="space-y-4">
          <CustomerPicker
            customers={customers}
            selectedCustomerId={customerId}
            onSelectCustomer={setCustomerId}
            onCreateCustomer={onCreateCustomer}
          />

          <SaleSummary
            locations={locations}
            locationId={effectiveLocationId}
            locked={Boolean(lockedLocationId)}
            isMultiBranch={isMultiBranch}
            onChangeLocation={(nextId) => {
              setSelectedLocationId(nextId);
              setStockOverrides({});
            }}
            itemCount={itemCount}
            total={total}
            saving={saving || submitting}
            canSave={lines.length > 0}
            canConfirm={lines.length > 0 && !hasOverStockLine}
            isEditing={Boolean(editingOrder)}
            errorMessage={submitError}
            onConfirm={() => void handleSave("CONFIRMED")}
            onSavePending={() => void handleSave("PENDING")}
          />
        </div>
      </div>
    </div>
  );
}

