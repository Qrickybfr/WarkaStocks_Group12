// Owner: Lensa
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { NewPurchaseContainer } from "@/components/purchases/NewPurchaseContainer";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function Page() {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (!canAccess(role, "/purchases/new")) redirect("/forbidden");

  return (
    <div>
      <PageHeader
        title="New purchase order"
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

      <NewPurchaseContainer />
    </div>
  );
}
