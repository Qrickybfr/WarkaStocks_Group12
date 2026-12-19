import { redirect } from "next/navigation";

import { RestockPage } from "@/components/restock/RestockPage";
import { getRole } from "@/lib/session";

export default async function Page() {
  const role = await getRole();

  if (role !== "STOREKEEPER") {
    redirect("/forbidden");
  }

  return <RestockPage role={role} />;
}
