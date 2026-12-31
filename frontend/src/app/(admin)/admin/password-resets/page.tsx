import { redirect } from "next/navigation";
import { PasswordResetRequestsPanel } from "@/components/admin/PasswordResetRequestsPanel";
import { PageHeader } from "@/components/layout/PageHeader";
import { getRole } from "@/lib/session";

export default async function PasswordResetsPage() {
  const role = await getRole();
  if (!role) redirect("/login");
  if (role !== "SUPER_ADMIN") redirect("/forbidden");

  return (
    <div>
      <PageHeader
        title="Password resets"
        description="Confirm who is asking before you approve a new temporary password."
      />
      <PasswordResetRequestsPanel />
    </div>
  );
}
