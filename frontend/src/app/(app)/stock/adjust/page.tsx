
import { redirect } from "next/navigation";
import { getRole } from "@/lib/session";
import { AdjustmentPageClient } from "@/components/stock/AdjustmentPageClient";

export default async function Page() {
  const role = await getRole();

  if (role !== "BUSINESS_ADMIN" && role !== "STOREKEEPER") {
    redirect("/forbidden");
  }

  return <AdjustmentPageClient />;
}
