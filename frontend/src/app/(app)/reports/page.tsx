// Owner: Lensa
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoadingState } from "@/components/feedback/LoadingState";
import { PageHeader } from "@/components/layout/PageHeader";
import { ReportsContainer } from "@/components/reports/ReportsContainer";
import { getRole } from "@/lib/session";

async function ReportsContent({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (role !== "BUSINESS_ADMIN" && role !== "STOREKEEPER") {
    redirect("/forbidden");
  }

  const { view } = await searchParams;
  const expectedView =
    role === "STOREKEEPER"
      ? "stock"
      : view === "stock"
        ? "stock"
        : "sales";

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

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  return (
    <Suspense fallback={<LoadingState message="Loading report..." />}>
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}
