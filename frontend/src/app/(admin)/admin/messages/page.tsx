import { redirect } from "next/navigation";
import { AdminMessagesView } from "@/components/admin/AdminMessagesView";
import { getRole } from "@/lib/session";

export default async function AdminMessagesPage() {
  const role = await getRole();
  if (!role) redirect("/login");
  if (role !== "SUPER_ADMIN") redirect("/forbidden");

  return <AdminMessagesView />;
}

