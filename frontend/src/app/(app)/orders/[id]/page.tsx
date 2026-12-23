// Owner: Lensa
import { redirect } from "next/navigation";
import { OrderDetailContainer } from "@/components/orders/OrderDetailContainer";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (!canAccess(role, "/orders")) redirect("/forbidden");

  const { id } = await params;
  const readOnly = role === "BUSINESS_ADMIN";

  return <OrderDetailContainer orderId={id} readOnly={readOnly} />;
}
