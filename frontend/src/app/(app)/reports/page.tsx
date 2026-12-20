// Owner: Lensa
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { ReportsContainer } from "@/components/reports/ReportsContainer";
import { getRole } from "@/lib/session";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (role !== "STOREKEEPER" && role !== "SALES_REP") {
    redirect("/forbidden");
  }

  const expectedView = role === "STOREKEEPER" ? "stock" : "sales";
  const { view } = await searchParams;
  if (view !== expectedView) {
    redirect(`/reports?view=${expectedView}`);
  }

  return (
    <div>
      <PageHeader
        title={expectedView === "stock" ? "Stock report" : "Sales report"}
        description={
          expectedView === "stock"
            ? "Inventory levels, low-stock items, and valuation across locations."
            : "Sales revenue, order volume, and top-selling products."
        }
      />

      <ReportsContainer view={expectedView} />
    </div>
  );
}
