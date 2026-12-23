"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import {
  NewPurchaseForm,
  type NewPurchasePayload,
} from "@/components/purchases/NewPurchaseForm";
import { useMockArea } from "@/lib/api/flags";
import {
  useCreatePurchaseOrder,
  useCreateSupplier,
  useIssuePurchaseOrder,
  useSuppliers,
} from "@/lib/hooks/commerce/use-purchases";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";

export function NewPurchaseContainer() {
  const router = useRouter();
  const isMockPurchases = useMockArea("PURCHASES");
  const suppliersQuery = useSuppliers();
  const productsQuery = useProducts();
  const { branches, mode, defaultBranchId, currentBranchId, canChooseBranch } =
    useBranches();
  const createOrder = useCreatePurchaseOrder();
  const createSupplier = useCreateSupplier();
  const issueOrder = useIssuePurchaseOrder();

  const createdSupplierRef = useRef<{ name: string; id: string } | null>(null);
  const createdProductsRef = useRef<Map<string, string>>(new Map());
  const createdPoRef = useRef<string | null>(null);

  async function handleSaveOrder(payload: NewPurchasePayload) {
    if (isMockPurchases) {
      await createOrder.mutateAsync(payload);
      router.push("/purchases");
      return;
    }

    let supplierId = payload.supplierId;
    if (!supplierId) {
      const normalizedSupplier = payload.supplierName.trim().toLowerCase();
      if (createdSupplierRef.current?.name === normalizedSupplier) {
        supplierId = createdSupplierRef.current.id;
      } else {
        const supplier = await createSupplier.mutateAsync({
          name: payload.supplierName,
          phone: payload.supplierPhone,
          leadTimeDays: 0,
        });
        createdSupplierRef.current = {
          name: normalizedSupplier,
          id: supplier.id,
        };
        supplierId = supplier.id;
      }
    }

    const resolvedItems = [];
    for (const item of payload.items) {
      let productId = item.productId;
      if (!productId) {
        const skuKey = item.sku.trim().toUpperCase();
        const cachedId = createdProductsRef.current.get(skuKey);
        if (cachedId) {
          productId = cachedId;
        } else {
          const created = await productsQuery.addProduct({
            categoryId: item.categoryId,
            sku: item.sku,
            name: item.name,
            unit: item.unit,
            price: item.price,
            costPrice: item.unitCost,
            reorderPoint: item.reorderPoint,
            leadTimeDays: item.leadTimeDays ?? 0,
            imageUrl: item.imageUrl,
          });
          createdProductsRef.current.set(skuKey, created.id);
          productId = created.id;
        }
      }
      resolvedItems.push({
        ...item,
        productId,
      });
    }

    let poId = createdPoRef.current;
    if (!poId) {
      const createdPo = await createOrder.mutateAsync({
        ...payload,
        supplierId,
        items: resolvedItems,
      });
      poId = createdPo.id;
      createdPoRef.current = poId;
    }

    try {
      await issueOrder.mutateAsync(poId);
    } catch (err) {
      const reason =
        err instanceof Error && err.message ? err.message : "Issue failed.";
      throw new Error(
        `Order saved as a draft, but could not be issued: ${reason}`,
      );
    }

    createdSupplierRef.current = null;
    createdProductsRef.current.clear();
    createdPoRef.current = null;
    router.push("/purchases");
  }

  return (
    <NewPurchaseForm
      suppliers={suppliersQuery.data ?? []}
      products={productsQuery.products}
      categories={productsQuery.categories}
      locations={branches}
      isMultiBranch={mode === "multi"}
      defaultLocationId={currentBranchId ?? defaultBranchId}
      lockLocation={!canChooseBranch}
      saving={
        createOrder.isPending ||
        createSupplier.isPending ||
        issueOrder.isPending
      }
      onCreateCategory={productsQuery.addCategory}
      onSaveOrder={handleSaveOrder}
    />
  );
}
