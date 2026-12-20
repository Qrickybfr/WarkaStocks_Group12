
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { StockAdjustmentForm } from "./StockAdjustmentForm";

export function AdjustmentPageClient() {
  const router = useRouter();
  const { products } = useProducts();
  const { adjustStock } = useStock();
  const { branches, mode, currentBranchId, defaultBranchId } = useBranches();

  function handleAdjustment(data: {
    productId: string;
    locationId: string;
    quantity: number;
    type: "COUNT" | "DAMAGE";
    reason: string;
  }) {
    adjustStock(data);
    router.push("/stock");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          href="/stock"
          className="text-sm text-muted-foreground hover:text-foreground"
        >
          ← Back to stock
        </Link>

        <h1 className="mt-3 text-2xl font-bold">Adjust stock</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Correct inventory quantities or record damaged products.
        </p>
      </div>

      <div className="rounded-lg border bg-card p-5">
        <StockAdjustmentForm
          products={products}
          locations={branches}
          lockedLocationId={currentBranchId ?? defaultBranchId}
          isMultiBranch={mode === "multi"}
          onSubmit={handleAdjustment}
        />
      </div>
    </div>
  );
}
