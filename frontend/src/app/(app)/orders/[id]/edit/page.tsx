import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { NewSaleContainer } from "@/components/orders/NewSaleContainer";
import { getRole } from "@/lib/session";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const role = await getRole();
  if (!role) redirect("/login");
  if (role !== "SALES_REP") redirect("/forbidden");

  const { id } = await params;
  return (
    <div>
      <PageHeader title="Edit pending order" />
      <NewSaleContainer orderId={id} />
    </div>
  );
}
