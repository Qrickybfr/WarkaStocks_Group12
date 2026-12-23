// Owner: Lensa
import { redirect } from "next/navigation";
import { CustomersContainer } from "@/components/customers/CustomersContainer";
import { PageHeader } from "@/components/layout/PageHeader";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function Page() {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (!canAccess(role, "/customers")) redirect("/forbidden");

  const readOnly = role === "BUSINESS_ADMIN";

  return (
    <div>
      <PageHeader
        title="Customers"
        description={
          readOnly
            ? "View-only list of customers and their orders."
            : "Your customers."
        }
      />

      <CustomersContainer readOnly={readOnly} />
    </div>
  );
}
