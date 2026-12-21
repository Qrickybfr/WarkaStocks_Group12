import { redirect } from "next/navigation";

import { RestockPage } from "@/components/restock/RestockPage";
import { canAccess } from "@/lib/permissions";
import { getRole } from "@/lib/session";

export default async function Page() {
  const role = await getRole();

  if (!role) {
    redirect("/select-role");
  }

  if (!canAccess(role, "/ai/restock")) {
    redirect("/forbidden");
  }

  return <RestockPage role={role} />;
}
