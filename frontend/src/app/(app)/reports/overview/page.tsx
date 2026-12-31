import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessReportContainer } from "@/components/reports/BusinessReportContainer";
import { ReportTabs } from "@/components/reports/ReportTabs";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function BusinessReportPage() {
  const role = await getRole();
  if (!role) redirect("/login");
  if (!canAccess(role, "/reports/overview")) {
    redirect("/forbidden");
  }

  return (
    <div>
      <PageHeader
        title="Business report"
        description="Sales, received purchases, and inventory value across your business."
      />
      <ReportTabs active="overview" />
      <BusinessReportContainer />
    </div>
  );
}

