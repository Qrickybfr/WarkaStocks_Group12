"use client";

import { CustomersView } from "@/components/customers/CustomersView";
import {
  useCreateCustomer,
  useCustomers,
  useUpdateCustomer,
} from "@/lib/hooks/commerce/use-customers";

export function CustomersContainer({
  readOnly = false,
}: {
  readOnly?: boolean;
}) {
  const customersQuery = useCustomers();
  const createCustomer = useCreateCustomer();
  const updateCustomer = useUpdateCustomer();

  return (
    <CustomersView
      customers={customersQuery.data ?? []}
      readOnly={readOnly}
      isLoading={customersQuery.isLoading}
      loadError={customersQuery.error ?? null}
      saving={createCustomer.isPending || updateCustomer.isPending}
      onRetry={() => void customersQuery.refetch()}
      onCreateCustomer={async (input) => {
        await createCustomer.mutateAsync(input);
      }}
      onUpdateCustomer={async (id, input) => {
        await updateCustomer.mutateAsync({ id, input });
      }}
    />
  );
}

