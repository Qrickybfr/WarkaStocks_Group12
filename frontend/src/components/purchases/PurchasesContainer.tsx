"use client";

import { PurchasesView } from "@/components/purchases/PurchasesView";
import {
  usePurchaseOrders,
  useSuppliers,
} from "@/lib/hooks/commerce/use-purchases";
import { useProducts } from "@/lib/hooks/inventory/use-products";

export function PurchasesContainer() {
  const poQuery = usePurchaseOrders();
  const suppliersQuery = useSuppliers();
  const productsQuery = useProducts();

  const isLoading =
    poQuery.isLoading || suppliersQuery.isLoading || productsQuery.isLoading;
  const loadError =
    poQuery.error ?? suppliersQuery.error ?? productsQuery.error ?? null;

  return (
    <PurchasesView
      purchaseOrders={poQuery.data ?? []}
      suppliers={suppliersQuery.data ?? []}
      products={productsQuery.products}
      isLoading={isLoading}
      loadError={loadError}
      onRetry={() => {
        void poQuery.refetch();
        void suppliersQuery.refetch();
        void productsQuery.retry();
      }}
    />
  );
}
