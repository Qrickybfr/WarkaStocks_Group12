import { redirect } from "next/navigation";
import { ApprovalQueue } from "@/components/admin/ApprovalQueue";
import { getRole } from "@/lib/session";

// Owner: Ezbel
export default async function AdminApprovalsPage() {
  const role = await getRole();
  if (!role) redirect("/select-role");
  if (role !== "SUPER_ADMIN") redirect("/forbidden");

  return <ApprovalQueue />;
}
