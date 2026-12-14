
import { getRole } from "@/lib/session";
import { redirect } from "next/navigation";
import StockClient from "@/components/stock/StockClient";

export default async function Page() {
  const role = await getRole();

  if (!role) {
    redirect("/login");
  }

  return <StockClient role={role} />;
}
