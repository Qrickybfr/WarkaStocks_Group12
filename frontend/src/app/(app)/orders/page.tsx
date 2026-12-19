import { redirect } from "next/navigation";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";
import { OwnerOrdersView } from "@/components/orders/OwnerOrdersView";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

// Owner: Lensa
export default async function Page() {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (!canAccess(role, "/orders")) redirect("/forbidden");

  if (role === "BUSINESS_ADMIN") {
    return <OwnerOrdersView />;
  }

  return (
    <PlaceholderPage
      title="Orders"
      description="All sales orders."
      owner="Lensa"
      roles="Owner, Sales Rep"
      items={[
        "Orders table: order number, customer, date, total, status (Confirmed, Complete)",
        "Filters: status and date range; pagination",
        "New sale button",
      ]}
    />
  );
}
