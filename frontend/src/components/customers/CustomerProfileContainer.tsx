"use client";

import { CustomerProfileView } from "@/components/customers/CustomerProfileView";
import {
  useCustomers,
  useUpdateCustomer,
} from "@/lib/hooks/commerce/use-customers";
import { useOrders } from "@/lib/hooks/commerce/use-orders";

export function CustomerProfileContainer({
  customerId,
  readOnly = false,
}: {
  customerId: string;
  readOnly?: boolean;
}) {
  const customersQuery = useCustomers();
  const ordersQuery = useOrders();
  const updateCustomer = useUpdateCustomer();

  const customer =
    (customersQuery.data ?? []).find((c) => c.id === customerId) ?? null;
  const customerOrders = (ordersQuery.data ?? []).filter(
    (o) => o.customerId === customerId,
  );

  const isLoading = customersQuery.isLoading || ordersQuery.isLoading;
  const loadError = customersQuery.error ?? ordersQuery.error ?? null;

  return (
    <CustomerProfileView
      customer={customer}
      orders={customerOrders}
      readOnly={readOnly}
      isLoading={isLoading}
      loadError={loadError}
      saving={updateCustomer.isPending}
      onRetry={() => {
        void customersQuery.refetch();
        void ordersQuery.refetch();
      }}
      onUpdateCustomer={async (id, input) => {
        await updateCustomer.mutateAsync({ id, input });
      }}
    />
  );
}

