// Owner: Lensa
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { PurchaseDetailContainer } from "@/components/purchases/PurchaseDetailContainer";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div>
      <PageHeader
        title={`Purchase order ${id}`}
        actions={
          <Link
            href="/purchases"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to purchase orders</span>
          </Link>
        }
      />

      <PurchaseDetailContainer poId={id} />
    </div>
  );
}
