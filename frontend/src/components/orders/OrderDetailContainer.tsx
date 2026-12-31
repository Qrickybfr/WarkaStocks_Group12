"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { OrderDetailView } from "@/components/orders/OrderDetailView";
import { useCustomers } from "@/lib/hooks/commerce/use-customers";
import {
  useCancelOrder,
  useConfirmOrder,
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
  const cancelOrder = useCancelOrder();
  const confirmOrder = useConfirmOrder();

  const orders = ordersQuery.data ?? [];
  const order =
    orders.find((o) => o.id === orderId || o.orderNo === orderId) ?? null;
  const customer = order?.customerId
    ? (customersQuery.data ?? []).find((c) => c.id === order.customerId) ??
      order.customer ??
      null
    : null;
  const branchName = order
    ? (order.branchName ??
      branches.find((b) => b.id === order.locationId)?.name ??
      null)
    : null;

  const isLoading =
    ordersQuery.isLoading ||
    customersQuery.isLoading ||
    productsQuery.isLoading;
  const loadError =
    ordersQuery.error ?? customersQuery.error ?? productsQuery.error ?? null;

  return (
    <div>
      <PageHeader
        title={order ? `Order ${order.orderNo}` : "Order details"}
        actions={
          <Link
            href="/orders"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to orders</span>
          </Link>
        }
      />

      <OrderDetailView
        order={order}
        customer={customer}
        products={productsQuery.products}
        branchName={mode === "multi" ? branchName : null}
        readOnly={readOnly}
        isLoading={isLoading}
        loadError={loadError}
        saving={
          markComplete.isPending ||
          cancelOrder.isPending ||
          confirmOrder.isPending
        }
        onRetry={() => {
          void ordersQuery.refetch();
          void customersQuery.refetch();
          void productsQuery.retry();
        }}
        onConfirmOrder={async () => {
          if (!order) return;
          await confirmOrder.mutateAsync(order.id);
        }}
        onMarkComplete={async () => {
          if (!order) return;
          await markComplete.mutateAsync(order.id);
        }}
        onCancelOrder={async () => {
          if (!order) return;
          await cancelOrder.mutateAsync(order.id);
        }}
      />
    </div>
  );
}
