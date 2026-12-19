// Owner: Lensa
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { PurchaseDetailView } from "@/components/purchases/PurchaseDetailView";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  async function handleIssue() {
    "use server";
    // TODO: connect to POST /purchases/[id]/issue API
  }

  async function handleCancel() {
    "use server";
    // TODO: connect to POST /purchases/[id]/cancel API
  }

  async function handleReceive() {
    "use server";
    // TODO: connect to POST /purchases/[id]/receive API
  }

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

      <PurchaseDetailView
        purchaseOrder={null}
        supplier={null}
        products={[]}
        locations={[]}
        onIssue={handleIssue}
        onCancel={handleCancel}
        onReceive={handleReceive}
      />
    </div>
  );
}
