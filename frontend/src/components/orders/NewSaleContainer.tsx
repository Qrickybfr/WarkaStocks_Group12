"use client";

import { NewSaleForm } from "@/components/orders/NewSaleForm";
import {
  useCreateCustomer,
  useCustomers,
} from "@/lib/hooks/commerce/use-customers";
import { useConfirmSale } from "@/lib/hooks/commerce/use-orders";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import { useBranches } from "@/lib/hooks/platform/use-branches";

export function NewSaleContainer() {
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
    branchesLoading;
  const loadError =
    productsQuery.error ?? customersQuery.error ?? null;

  return (
    <NewSaleForm
      products={productsQuery.products}
      customers={customersQuery.data ?? []}
      locations={branches}
      lockedLocationId={currentBranchId ?? defaultBranchId}
      isMultiBranch={mode === "multi"}
      stock={stockLevels}
      isLoading={isLoading}
      loadError={loadError}
      saving={confirmSale.isPending}
      onConfirm={async (payload) => {
        await confirmSale.mutateAsync(payload);
      }}
      onCreateCustomer={async (input) => {
        return createCustomer.mutateAsync(input);
      }}
    />
  );
}
