"use client";

import { useRouter } from "next/navigation";
import { NewPurchaseForm } from "@/components/purchases/NewPurchaseForm";
import {
  useCreatePurchaseOrder,
  useSuppliers,
} from "@/lib/hooks/commerce/use-purchases";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";

export function NewPurchaseContainer() {
  const router = useRouter();
  const suppliersQuery = useSuppliers();
  const productsQuery = useProducts();
  const { branches, mode, defaultBranchId, currentBranchId, canChooseBranch } =
    useBranches();
  const createOrder = useCreatePurchaseOrder();

  return (
    <NewPurchaseForm
      suppliers={suppliersQuery.data ?? []}
      products={productsQuery.products}
      categories={productsQuery.categories}
      locations={branches}
      isMultiBranch={mode === "multi"}
      defaultLocationId={currentBranchId ?? defaultBranchId}
      lockLocation={!canChooseBranch}
      saving={createOrder.isPending}
      onCreateCategory={productsQuery.addCategory}
      onSaveOrder={async (payload) => {
        await createOrder.mutateAsync(payload);
        router.push("/purchases");
      }}
    />
  );
}
