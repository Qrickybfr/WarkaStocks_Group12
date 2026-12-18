import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BusinessesManagement } from "@/components/admin/BusinessesManagement";
import { getRole } from "@/lib/session";

// Owner: Ezbel
export default async function AdminBusinessesPage() {
  const role = await getRole();
  if (!role) redirect("/login");
  if (role !== "SUPER_ADMIN") redirect("/forbidden");

  return (
    <Suspense fallback={null}>
      <BusinessesManagement />
    </Suspense>
  );
}
