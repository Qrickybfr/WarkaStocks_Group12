
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { idempotencyKey } from "@/lib/api/client";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { StockTransferForm } from "./StockTransferForm";

export function TransferPageClient() {
  const router = useRouter();
  const { products } = useProducts();
  const { transferStock } = useStock();
  const { branches, mode, currentBranchId, defaultBranchId, canChooseBranch } =
    useBranches();
  const preferredBranchId = currentBranchId ?? defaultBranchId;
  const attemptRef = useRef<{ signature: string; key: string } | null>(null);

  async function handleTransfer(data: {
    productId: string;
    fromLocationId: string;
    toLocationId: string;
    quantity: number;
    reason: string;
  }) {
    const signature = JSON.stringify(data);
    const key =
      attemptRef.current?.signature === signature
        ? attemptRef.current.key
        : idempotencyKey();
    attemptRef.current = { signature, key };

    await transferStock({ ...data, idempotencyKey: key });
    attemptRef.current = null;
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
        <h1 className="mt-3 text-2xl font-bold">Transfer stock</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Move products between your business branches.
        </p>
      </div>

      {mode === "single" ? (
        <div className="rounded-lg border bg-card p-6 text-center">
          <p className="text-sm text-muted-foreground">
            Add a second branch in Settings to transfer stock.
          </p>
        </div>
      ) : (
        <div className="rounded-lg border bg-card p-5">
          <StockTransferForm
            products={products}
            locations={branches}
            defaultFromLocationId={preferredBranchId}
            lockedFromLocationId={canChooseBranch ? null : preferredBranchId}
            onSubmit={handleTransfer}
          />
        </div>
      )}
    </div>
  );
}
