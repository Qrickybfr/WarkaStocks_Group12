// Owner: Lensa
import { Plus } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/PageHeader";
import { PurchasesContainer } from "@/components/purchases/PurchasesContainer";

export default function Page() {
  return (
    <div>
      <PageHeader
        title="Purchase orders"
        description="Manage procurement and incoming deliveries."
        actions={
          <Link
            href="/purchases/new"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>New purchase order</span>
          </Link>
        }
      />

      <PurchasesContainer />
    </div>
  );
}
