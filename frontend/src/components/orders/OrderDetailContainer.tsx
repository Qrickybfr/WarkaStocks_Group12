"use client";

import { OrderDetailView } from "@/components/orders/OrderDetailView";
import { useCustomers } from "@/lib/hooks/commerce/use-customers";
import {
  useMarkOrderComplete,
  useOrders,
} from "@/lib/hooks/commerce/use-orders";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";

export function OrderDetailContainer({
  orderId,
  readOnly = false,
}: {
  orderId: string;
  readOnly?: boolean;
}) {
  const ordersQuery = useOrders();
  const customersQuery = useCustomers();
  const productsQuery = useProducts();
  const { branches, mode } = useBranches();
  const markComplete = useMarkOrderComplete();

  const orders = ordersQuery.data ?? [];
  const order =
    orders.find((o) => o.id === orderId || o.orderNo === orderId) ?? null;
  const customer = order?.customerId
    ? (customersQuery.data ?? []).find((c) => c.id === order.customerId) ?? null
    : null;
  const branchName = order
    ? (branches.find((b) => b.id === order.locationId)?.name ?? null)
    : null;

  const isLoading =
    ordersQuery.isLoading ||
    customersQuery.isLoading ||
    productsQuery.isLoading;
  const loadError =
    ordersQuery.error ?? customersQuery.error ?? productsQuery.error ?? null;

  return (
    <OrderDetailView
      order={order}
      customer={customer}
      products={productsQuery.products}
      branchName={mode === "multi" ? branchName : null}
      readOnly={readOnly}
      isLoading={isLoading}
      loadError={loadError}
      saving={markComplete.isPending}
      onRetry={() => {
        void ordersQuery.refetch();
        void customersQuery.refetch();
        void productsQuery.retry();
      }}
      onMarkComplete={async () => {
        if (!order) return;
        await markComplete.mutateAsync(order.id);
      }}
    />
  );
}
