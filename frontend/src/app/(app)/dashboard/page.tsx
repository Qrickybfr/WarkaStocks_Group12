import { redirect } from "next/navigation";
import { ExecutiveDashboardContainer } from "@/components/dashboard/ExecutiveDashboardContainer";
import { getBusinessStatus, getRole } from "@/lib/session";

// Owner: Ezbel
export default async function DashboardPage() {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (role !== "BUSINESS_ADMIN") redirect("/forbidden");

  const status = await getBusinessStatus();
  if (status !== "ACTIVE") {
    redirect(
      status === "SUSPENDED"
        ? "/pending-approval?status=suspended"
        : "/pending-approval",
    );
  }

  return <ExecutiveDashboardContainer role={role} />;
}
