import { redirect } from "next/navigation";
import { StockMovementsPage } from "@/components/stock/StockMovementsPage";
import { getRole } from "@/lib/session";

export default async function Page() {
  const role = await getRole();

  if (role !== "BUSINESS_ADMIN" && role !== "STOREKEEPER") {
    redirect("/forbidden");
  }

  return <StockMovementsPage />;
}
