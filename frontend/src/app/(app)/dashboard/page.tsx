import { redirect } from "next/navigation";
import { ExecutiveDashboardContainer } from "@/components/dashboard/ExecutiveDashboardContainer";
import { getSession } from "@/lib/session";

export const instant = false;

// Owner: Ezbel
export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/select-role");
  if (session.role !== "BUSINESS_ADMIN") redirect("/forbidden");

  const status = session.business?.status;
  if (status !== "ACTIVE") {
    redirect(
      status === "SUSPENDED"
        ? "/pending-approval?status=suspended"
        : "/pending-approval",
    );
  }

  return (
    <ExecutiveDashboardContainer
      role={session.role}
      realRole={session.realRole ?? session.role}
    />
  );
}
