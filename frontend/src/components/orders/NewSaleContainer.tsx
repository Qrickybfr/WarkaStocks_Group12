"use client";

import { useRouter } from "next/navigation";
import { EmptyState } from "@/components/feedback/EmptyState";
import { NewSaleForm } from "@/components/orders/NewSaleForm";
import {
  useCreateCustomer,
  useCustomers,
} from "@/lib/hooks/commerce/use-customers";
import {
  useConfirmSale,
  useOrders,
  useUpdateOrder,
} from "@/lib/hooks/commerce/use-orders";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import { useBranches } from "@/lib/hooks/platform/use-branches";

export function NewSaleContainer({ orderId }: { orderId?: string }) {
  const router = useRouter();
  const ordersQuery = useOrders({ enabled: Boolean(orderId) });
  const updateOrder = useUpdateOrder();
  const productsQuery = useProducts();
  const customersQuery = useCustomers();
  const { branches, mode, currentBranchId, defaultBranchId, isLoading: branchesLoading } =
    useBranches();
  const { stockLevels } = useStock();
  const confirmSale = useConfirmSale();
  const createCustomer = useCreateCustomer();

  const isLoading =
    productsQuery.isLoading ||
    customersQuery.isLoading ||
    branchesLoading ||
    ordersQuery.isLoading;
  const loadError =
    productsQuery.error ?? customersQuery.error ?? ordersQuery.error ?? null;
  const editingOrder = orderId
    ? (ordersQuery.data?.find((order) => order.id === orderId) ?? null)
    : null;

  if (orderId && !isLoading && !loadError && editingOrder?.status !== "PENDING") {
    return (
      <EmptyState
        title="This order cannot be changed"
        description="Only pending orders can be edited."
      />
    );
  }

  return (
    <NewSaleForm
      key={isLoading ? "loading" : "ready"}
      editingOrder={editingOrder}
      products={productsQuery.products}
      customers={customersQuery.data ?? []}
      locations={branches}
      lockedLocationId={
        editingOrder?.locationId || (currentBranchId ?? defaultBranchId)
      }
      isMultiBranch={mode === "multi"}
      stock={stockLevels}
      isLoading={isLoading}
      loadError={loadError}
      saving={confirmSale.isPending || updateOrder.isPending}
      onConfirm={async (payload) => {
        if (!orderId) {
          await confirmSale.mutateAsync(payload);
          return;
        }
        await updateOrder.mutateAsync({ orderId, payload });
        router.push(`/orders/${orderId}`);
      }}
      onCreateCustomer={async (input) => {
        return createCustomer.mutateAsync(input);
      }}
    />
  );
}
