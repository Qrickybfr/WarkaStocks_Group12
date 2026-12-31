import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { NewPurchaseContainer } from "@/components/purchases/NewPurchaseContainer";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const role = await getRole();
  if (!role) redirect("/login");
  if (!canAccess(role, "/purchases/new")) redirect("/forbidden");

  const { id } = await params;
  return (
    <div>
      <PageHeader title="Edit draft purchase order" />
      <NewPurchaseContainer draftId={id} />
    </div>
  );
}
