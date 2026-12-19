
import { StockPage } from "@/components/stock/StockPage";
import { getRole } from "@/lib/session";

export default async function Page() {
  const role = await getRole();

  return <StockPage role={role} />;
}
