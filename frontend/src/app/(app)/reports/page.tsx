import { redirect } from "next/navigation";
import { PlaceholderPage } from "@/components/layout/PlaceholderPage";
import { getRole } from "@/lib/session";

// Owner: Lensa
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

  const { view } = await searchParams;
  if (role === "STOREKEEPER" && view === "sales") {
    redirect("/forbidden");
  }
  if (role === "SALES_REP" && view === "stock") {
    redirect("/forbidden");
  }

  const activeView =
    view === "stock" || view === "sales"
      ? view
      : role === "STOREKEEPER"
        ? "stock"
        : "sales";

  return (
    <PlaceholderPage
      title={activeView === "stock" ? "Stock Report" : "Sales Report"}
      description={
        activeView === "stock" ? "Stock reports." : "Sales reports."
      }
      owner="Lensa"
      roles={activeView === "stock" ? "Storekeeper" : "Sales Rep"}
      items={[
        "Date range filter, charts and a table",
        "Export to CSV and PDF buttons",
      ]}
    />
  );
}
