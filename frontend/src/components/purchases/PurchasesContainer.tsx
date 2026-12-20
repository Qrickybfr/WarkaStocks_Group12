"use client";

import { PurchasesView } from "@/components/purchases/PurchasesView";
import {
  useCancelPurchaseOrder,
  useCreateSupplier,
  usePurchaseOrders,
  useReceivePurchaseOrder,
  useSuppliers,
} from "@/lib/hooks/commerce/use-purchases";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";

export function PurchasesContainer() {
  const poQuery = usePurchaseOrders();
  const suppliersQuery = useSuppliers();
  const productsQuery = useProducts();
  const { branches, mode } = useBranches();
  const receivePo = useReceivePurchaseOrder();
  const cancelPo = useCancelPurchaseOrder();
  const createSupplier = useCreateSupplier();

  const isLoading =
    poQuery.isLoading || suppliersQuery.isLoading || productsQuery.isLoading;
  const loadError =
    poQuery.error ?? suppliersQuery.error ?? productsQuery.error ?? null;

  return (
    <PurchasesView
      purchaseOrders={poQuery.data ?? []}
      suppliers={suppliersQuery.data ?? []}
      products={productsQuery.products}
      locations={branches}
      isMultiBranch={mode === "multi"}
      isLoading={isLoading}
      loadError={loadError}
      savingAction={receivePo.isPending || cancelPo.isPending}
      savingSupplier={createSupplier.isPending}
      onReceiveOrder={async (id, idempotencyKey) => {
        await receivePo.mutateAsync({ id, idempotencyKey });
      }}
      onCancelOrder={async (id) => {
        await cancelPo.mutateAsync(id);
      }}
      onCreateSupplier={async (input) => {
        await createSupplier.mutateAsync(input);
      }}
      onRetry={() => {
        void poQuery.refetch();
        void suppliersQuery.refetch();
        void productsQuery.retry();
      }}
    />
  );
}
