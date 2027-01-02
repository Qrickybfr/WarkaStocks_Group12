"use client";

import { PurchaseDetailView } from "@/components/purchases/PurchaseDetailView";
import {
  useCancelPurchaseOrder,
  useIssuePurchaseOrder,
  usePurchaseOrders,
  useReceivePurchaseOrder,
  useSuppliers,
} from "@/lib/hooks/commerce/use-purchases";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import type { Role } from "@/types/platform";

export function PurchaseDetailContainer({
  poId,
  role = "BUSINESS_ADMIN",
}: {
  poId: string;
  role?: Role;
}) {
  const isStorekeeper = role === "STOREKEEPER";
  const isOwner = role === "BUSINESS_ADMIN";

  const poQuery = usePurchaseOrders();
  const suppliersQuery = useSuppliers({ enabled: isOwner });
  const productsQuery = useProducts();
  const { branches, mode, currentBranchId, isLoading: branchesLoading } =
    useBranches();

  const cancelPo = useCancelPurchaseOrder();
  const issuePo = useIssuePurchaseOrder();
  const receivePo = useReceivePurchaseOrder();

  const rawOrder =
    (poQuery.data ?? []).find((po) => po.id === poId || po.poNo === poId) ??
    null;

  const purchaseOrder =
    rawOrder &&
    isStorekeeper &&
    mode === "multi" &&
    currentBranchId &&
    rawOrder.locationId !== currentBranchId
      ? null
      : rawOrder;

  const supplier = purchaseOrder
    ? ((suppliersQuery.data ?? []).find(
        (s) => s.id === purchaseOrder.supplierId,
      ) ?? null)
    : null;

  const isLoading =
    poQuery.isLoading ||
    (isOwner && suppliersQuery.isLoading) ||
    productsQuery.isLoading ||
    branchesLoading;
  const loadError =
    poQuery.error ??
    (isOwner ? suppliersQuery.error : null) ??
    productsQuery.error ??
    null;

  const acting = cancelPo.isPending
    ? "cancel"
    : receivePo.isPending
      ? "receive"
      : issuePo.isPending
        ? "issue"
        : null;

  return (
    <PurchaseDetailView
      purchaseOrder={purchaseOrder}
      supplier={supplier}
      products={productsQuery.products}
      locations={branches}
      isMultiBranch={mode === "multi"}
      canCancel={isOwner}
      canReceive={isStorekeeper}
      isLoading={isLoading}
      loadError={loadError}
      acting={acting}
      onRetry={() => {
        void poQuery.refetch();
        if (isOwner) void suppliersQuery.refetch();
        void productsQuery.retry();
      }}
      onIssue={async () => {
        if (!purchaseOrder) return;
        await issuePo.mutateAsync(purchaseOrder.id);
      }}
      onCancel={async () => {
        if (!purchaseOrder) return;
        await cancelPo.mutateAsync(purchaseOrder.id);
      }}
      onReceive={async (idempotencyKey, items, note) => {
        if (!purchaseOrder) return;
        await receivePo.mutateAsync({
          id: purchaseOrder.id,
          idempotencyKey,
          locationId: purchaseOrder.locationId || currentBranchId || undefined,
          items,
          note,
        });
      }}
    />
  );
}
