"use client";

import { OrdersView } from "@/components/orders/OrdersView";
import { useCustomers } from "@/lib/hooks/commerce/use-customers";
import { useOrders } from "@/lib/hooks/commerce/use-orders";
import { useBranches } from "@/lib/hooks/platform/use-branches";

export function OrdersContainer({ readOnly = false }: { readOnly?: boolean }) {
  const ordersQuery = useOrders();
  const customersQuery = useCustomers();
  const { branches, mode } = useBranches();

  const isLoading = ordersQuery.isLoading || customersQuery.isLoading;
  const loadError = ordersQuery.error ?? customersQuery.error ?? null;

  return (
    <OrdersView
      orders={ordersQuery.data ?? []}
      customers={customersQuery.data ?? []}
      locations={branches}
      isMultiBranch={mode === "multi"}
      readOnly={readOnly}
      isLoading={isLoading}
      loadError={loadError}
      onRetry={() => {
        void ordersQuery.refetch();
        void customersQuery.refetch();
      }}
    />
  );
}

