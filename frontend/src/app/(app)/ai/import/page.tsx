import { redirect } from "next/navigation";

import { PhotoImportClient } from "@/components/import/PhotoImportClient";
import { getRole } from "@/lib/session";

export default async function Page() {
  const role = await getRole();

  if (role !== "STOREKEEPER" && role !== "BUSINESS_ADMIN") {
    redirect("/forbidden");
  }

  return <PhotoImportClient />;
}
