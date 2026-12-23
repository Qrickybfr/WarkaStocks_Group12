import { redirect } from "next/navigation";
import { SuperAdminDashboard } from "@/components/admin/SuperAdminDashboard";
import { getRole } from "@/lib/session";

// Owner: Ezbel
export default async function AdminDashboardPage() {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (role !== "SUPER_ADMIN") redirect("/forbidden");

  return <SuperAdminDashboard />;
}
