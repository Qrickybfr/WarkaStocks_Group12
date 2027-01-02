"use client";

import { useMemo } from "react";
import { PurchasesView } from "@/components/purchases/PurchasesView";
import {
  useCancelPurchaseOrder,
  useCreateSupplier,
  useIssuePurchaseOrder,
  usePurchaseOrders,
  useReceivePurchaseOrder,
  useSuppliers,
} from "@/lib/hooks/commerce/use-purchases";
import { downloadBackendCsv } from "@/components/reports/csv";
import { pushApiErrorToast } from "@/lib/api/notifications";
import { getErrorMessage } from "@/lib/errors";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import type { Role } from "@/types/platform";

export function PurchasesContainer({ role = "BUSINESS_ADMIN" }: { role?: Role }) {
  const isStorekeeper = role === "STOREKEEPER";
  const isOwner = role === "BUSINESS_ADMIN";

  const poQuery = usePurchaseOrders();
  const suppliersQuery = useSuppliers({ enabled: isOwner });
  const productsQuery = useProducts();
  const { branches, mode, currentBranchId } = useBranches();
  const receivePo = useReceivePurchaseOrder();
  const cancelPo = useCancelPurchaseOrder();
  const issuePo = useIssuePurchaseOrder();
  const createSupplier = useCreateSupplier();

  const visibleOrders = useMemo(() => {
    const orders = poQuery.data ?? [];
    if (isStorekeeper && mode === "multi" && currentBranchId) {
      return orders.filter((po) => po.locationId === currentBranchId);
    }
    return orders;
  }, [poQuery.data, isStorekeeper, mode, currentBranchId]);

  const isLoading =
    poQuery.isLoading ||
    (isOwner && suppliersQuery.isLoading) ||
    productsQuery.isLoading;
  const loadError =
    poQuery.error ??
    (isOwner ? suppliersQuery.error : null) ??
    productsQuery.error ??
    null;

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
      savingAction={
        receivePo.isPending || cancelPo.isPending || issuePo.isPending
      }
      savingSupplier={createSupplier.isPending}
      onReceiveOrder={async (id, idempotencyKey, items, note, locationId) => {
        await receivePo.mutateAsync({
          id,
          idempotencyKey,
          items,
          note,
          locationId,
        });
      }}
      onIssueOrder={async (id) => {
        await issuePo.mutateAsync(id);
      }}
      onCancelOrder={async (id) => {
        await cancelPo.mutateAsync(id);
      }}
      onExportCsv={
        isOwner
          ? () => {
              downloadBackendCsv(
                "/reports/purchases.csv",
                "purchases.csv",
              ).catch((err: unknown) => pushApiErrorToast(getErrorMessage(err)));
            }
          : undefined
      }
      onCreateSupplier={async (input) => {
        await createSupplier.mutateAsync(input);
      }}
      onRetry={() => {
        void poQuery.refetch();
        if (isOwner) void suppliersQuery.refetch();
        void productsQuery.retry();
      }}
    />
  );
}
