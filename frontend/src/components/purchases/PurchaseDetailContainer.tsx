"use client";

import { PurchaseDetailView } from "@/components/purchases/PurchaseDetailView";
import {
  useCancelPurchaseOrder,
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
  const { branches, mode, isLoading: branchesLoading } = useBranches();

  const cancelPo = useCancelPurchaseOrder();
  const receivePo = useReceivePurchaseOrder();

  const purchaseOrder =
    (poQuery.data ?? []).find((po) => po.id === poId || po.poNo === poId) ??
    null;
  const supplier = purchaseOrder
    ? ((suppliersQuery.data ?? []).find(
        (s) => s.id === purchaseOrder.supplierId,
      ) ?? null)
    : null;

  const isLoading =
    poQuery.isLoading ||
    suppliersQuery.isLoading ||
    productsQuery.isLoading ||
    branchesLoading;
  const loadError =
    poQuery.error ?? suppliersQuery.error ?? productsQuery.error ?? null;

  const acting = cancelPo.isPending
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
      isMultiBranch={mode === "multi"}
      isLoading={isLoading}
      loadError={loadError}
      acting={acting}
      onRetry={() => {
        void poQuery.refetch();
        void suppliersQuery.refetch();
        void productsQuery.retry();
      }}
      onCancel={async () => {
        if (!purchaseOrder) return;
        await cancelPo.mutateAsync(purchaseOrder.id);
      }}
      onReceive={async (idempotencyKey) => {
        if (!purchaseOrder) return;
        await receivePo.mutateAsync({ id: purchaseOrder.id, idempotencyKey });
      }}
    />
  );
}
