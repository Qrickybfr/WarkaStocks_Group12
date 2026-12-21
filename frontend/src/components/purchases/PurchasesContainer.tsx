"use client";

import { useMemo } from "react";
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
import type { Role } from "@/types/platform";

export function PurchasesContainer({ role = "BUSINESS_ADMIN" }: { role?: Role }) {
  const poQuery = usePurchaseOrders();
  const suppliersQuery = useSuppliers();
  const productsQuery = useProducts();
  const { branches, mode, currentBranchId } = useBranches();
  const receivePo = useReceivePurchaseOrder();
  const cancelPo = useCancelPurchaseOrder();
  const createSupplier = useCreateSupplier();

  const isStorekeeper = role === "STOREKEEPER";
  const isOwner = role === "BUSINESS_ADMIN";

  const visibleOrders = useMemo(() => {
    const orders = poQuery.data ?? [];
    if (isStorekeeper && mode === "multi" && currentBranchId) {
      return orders.filter((po) => po.locationId === currentBranchId);
    }
    return orders;
  }, [poQuery.data, isStorekeeper, mode, currentBranchId]);

  const isLoading =
    poQuery.isLoading || suppliersQuery.isLoading || productsQuery.isLoading;
  const loadError =
    poQuery.error ?? suppliersQuery.error ?? productsQuery.error ?? null;

  return (
    <PurchasesView
      purchaseOrders={visibleOrders}
      suppliers={suppliersQuery.data ?? []}
      products={productsQuery.products}
      locations={branches}
      isMultiBranch={mode === "multi"}
      canCreate={isOwner}
      canCancel={isOwner}
      canReceive={isStorekeeper}
      canManageSuppliers={isOwner}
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
