// Owner: Lensa
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CustomerProfileContainer } from "@/components/customers/CustomerProfileContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (!canAccess(role, "/customers")) redirect("/forbidden");

  const { id } = await params;
  const readOnly = role === "BUSINESS_ADMIN";

  return (
    <div>
      <PageHeader
        title={`Customer ${id}`}
        actions={
          <Link
            href="/customers"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to customers</span>
          </Link>
        }
      />

      <CustomerProfileContainer customerId={id} readOnly={readOnly} />
    </div>
  );
}
