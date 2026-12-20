"use client";

import { NewPurchaseForm } from "@/components/purchases/NewPurchaseForm";
import {
  useCreatePurchaseDraft,
  useSuppliers,
} from "@/lib/hooks/commerce/use-purchases";
import { useProducts } from "@/lib/hooks/inventory/use-products";

export function NewPurchaseContainer() {
  const suppliersQuery = useSuppliers();
  const productsQuery = useProducts();
  const createDraft = useCreatePurchaseDraft();

  return (
    <NewPurchaseForm
      suppliers={suppliersQuery.data ?? []}
      products={productsQuery.products}
      saving={createDraft.isPending}
      onSaveDraft={async (payload) => {
        await createDraft.mutateAsync(payload);
      }}
    />
  );
}
