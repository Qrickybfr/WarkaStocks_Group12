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

export function PurchaseDetailContainer({ poId }: { poId: string }) {
  const poQuery = usePurchaseOrders();
  const suppliersQuery = useSuppliers();
  const productsQuery = useProducts();
  const { branches, mode, currentBranchId, defaultBranchId, isLoading: branchesLoading } =
    useBranches();

  const issuePo = useIssuePurchaseOrder();
  const cancelPo = useCancelPurchaseOrder();
  const receivePo = useReceivePurchaseOrder();

  const purchaseOrder =
    (poQuery.data ?? []).find((po) => po.id === poId || po.poNo === poId) ??
    null;
  const supplier = purchaseOrder
    ? (suppliersQuery.data ?? []).find(
        (s) => s.id === purchaseOrder.supplierId,
      ) ?? null
    : null;

  const isLoading =
    poQuery.isLoading ||
    suppliersQuery.isLoading ||
    productsQuery.isLoading ||
    branchesLoading;
  const loadError =
    poQuery.error ??
    suppliersQuery.error ??
    productsQuery.error ??
    null;

  const acting = issuePo.isPending
    ? "issue"
    : cancelPo.isPending
      ? "cancel"
      : receivePo.isPending
        ? "receive"
        : null;

  return (
    <PurchaseDetailView
      purchaseOrder={purchaseOrder}
      supplier={supplier}
      products={productsQuery.products}
      locations={branches}
      lockedLocationId={currentBranchId ?? defaultBranchId}
      isMultiBranch={mode === "multi"}
      isLoading={isLoading}
      loadError={loadError}
      acting={acting}
      onRetry={() => {
        void poQuery.refetch();
        void suppliersQuery.refetch();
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
      onReceive={async (payload) => {
        if (!purchaseOrder) return;
        await receivePo.mutateAsync({ id: purchaseOrder.id, payload });
      }}
    />
  );
}
