// Owner: Lensa
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { OrdersContainer } from "@/components/orders/OrdersContainer";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function Page() {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (!canAccess(role, "/orders")) redirect("/forbidden");

  const readOnly = role === "BUSINESS_ADMIN";

  return (
    <div>
      <PageHeader
        title="Orders"
        description={
          readOnly
            ? "View-only overview of customer sales orders."
            : "All sales orders."
        }
      />

      <OrdersContainer readOnly={readOnly} />
    </div>
  );
}
