"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import {
  NewPurchaseForm,
  type NewPurchasePayload,
  type PurchaseSaveAction,
} from "@/components/purchases/NewPurchaseForm";
import {
  useCreateSupplier,
  useIssuePurchaseOrder,
  usePurchaseOrders,
  useSavePurchaseOrder,
  useSuppliers,
} from "@/lib/hooks/commerce/use-purchases";
import { getErrorMessage } from "@/lib/errors";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";

/** Creates a purchase order, or edits the draft given by `draftId`. */
export function NewPurchaseContainer({ draftId }: { draftId?: string }) {
  const router = useRouter();
  const suppliersQuery = useSuppliers();
  const productsQuery = useProducts();
  const { branches, mode, defaultBranchId, currentBranchId, canChooseBranch } =
    useBranches();
  const ordersQuery = usePurchaseOrders({ enabled: Boolean(draftId) });
  const saveOrder = useSavePurchaseOrder();
  const createSupplier = useCreateSupplier();
  const issueOrder = useIssuePurchaseOrder();

  const createdSupplierRef = useRef<{ name: string; id: string } | null>(null);
  const createdProductsRef = useRef<Map<string, string>>(new Map());
  const createdPoRef = useRef<string | null>(draftId ?? null);

  async function handleSaveOrder(
    payload: NewPurchasePayload,
    action: PurchaseSaveAction,
  ) {
    let supplierId = payload.supplierId;
    if (!supplierId) {
      const normalizedSupplier = payload.supplierName.trim().toLowerCase();
      if (createdSupplierRef.current?.name === normalizedSupplier) {
        supplierId = createdSupplierRef.current.id;
      } else {
        const supplier = await createSupplier.mutateAsync({
          name: payload.supplierName,
          phone: payload.supplierPhone,
          leadTimeDays: 0,
        });
        createdSupplierRef.current = {
          name: normalizedSupplier,
          id: supplier.id,
        };
        supplierId = supplier.id;
      }
    }

    const resolvedItems = [];
    for (const item of payload.items) {
      let productId = item.productId;
      if (!productId) {
        const skuKey = item.sku.trim().toUpperCase();
        const cachedId = createdProductsRef.current.get(skuKey);
        if (cachedId) {
          productId = cachedId;
        } else {
          const created = await productsQuery.addProduct({
            categoryId: item.categoryId,
            sku: item.sku,
            name: item.name,
            unit: item.unit,
            price: item.price,
            costPrice: item.unitCost,
            reorderPoint: item.reorderPoint,
            leadTimeDays: item.leadTimeDays ?? 0,
            imageUrl: item.imageUrl,
          });
          createdProductsRef.current.set(skuKey, created.id);
          productId = created.id;
        }
      }
      resolvedItems.push({
        ...item,
        productId,
      });
    }

    // After a failed issue the same draft is saved again, so nothing is duplicated.
    const saved = await saveOrder.mutateAsync({
      draftId: createdPoRef.current,
      payload: { ...payload, supplierId, items: resolvedItems },
    });
    createdPoRef.current = saved.id;

    if (action === "draft") {
      router.push(`/purchases/${saved.id}`);
      return;
    }

    try {
      await issueOrder.mutateAsync(saved.id);
    } catch (err) {
      const reason =
        err instanceof Error && err.message ? err.message : "Issue failed.";
      throw new Error(
        `Order saved as a draft, but could not be issued: ${reason}`,
      );
    }

    createdSupplierRef.current = null;
    createdProductsRef.current.clear();
    router.push("/purchases");
  }

  const loadError = ordersQuery.error ?? suppliersQuery.error ?? productsQuery.error;
  if (draftId && loadError) {
    return <ErrorState description={getErrorMessage(loadError)} />;
  }
  if (
    draftId &&
    (ordersQuery.isLoading || suppliersQuery.isLoading || productsQuery.isLoading)
  ) {
    return <LoadingState message="Loading purchase order..." />;
  }
  const draft = draftId
    ? (ordersQuery.data?.find((po) => po.id === draftId) ?? null)
    : null;
  if (draftId && draft?.status !== "DRAFT") {
    return (
      <EmptyState
        title="This order cannot be changed"
        description="Only draft purchase orders can be edited."
      />
    );
  }

  return (
    <NewPurchaseForm
      draft={draft}
      suppliers={suppliersQuery.data ?? []}
      products={productsQuery.products}
      categories={productsQuery.categories}
      locations={branches}
      isMultiBranch={mode === "multi"}
      defaultLocationId={currentBranchId ?? defaultBranchId}
      lockLocation={!canChooseBranch}
      saving={
        saveOrder.isPending ||
        createSupplier.isPending ||
        issueOrder.isPending
      }
      onCreateCategory={productsQuery.addCategory}
      onSaveOrder={handleSaveOrder}
    />
  );
}
