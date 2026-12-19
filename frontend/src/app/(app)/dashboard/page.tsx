import { redirect } from "next/navigation";
import { ExecutiveDashboard } from "@/components/dashboard/ExecutiveDashboard";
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

  return <ExecutiveDashboard role={role} />;
}
