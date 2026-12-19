
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStock } from "@/lib/hooks/inventory/use-stocks";
import { useProducts } from "@/lib/hooks/inventory/use-products";
import { StockTransferForm } from "./StockTransferForm";

export function TransferPageClient() {
  const router = useRouter();
  const { products } = useProducts();
  const { locations, transferStock } = useStock();

  function handleTransfer(data: {
    productId: string;
    fromLocationId: string;
    toLocationId: string;
    quantity: number;
    reason: string;
  }) {
    transferStock(data);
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
          Move products between your business locations.
        </p>
      </div>

      <div className="rounded-lg border bg-card p-5">
        <StockTransferForm
          products={products}
          locations={locations}
          onSubmit={handleTransfer}
        />
      </div>
    </div>
  );
}
