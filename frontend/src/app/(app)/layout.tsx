import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import {
  getBusinessStatus,
  getMustChangePassword,
  getRole,
} from "@/lib/session";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const role = await getRole();
  if (!role) redirect("/login");
  if (await getMustChangePassword()) redirect("/change-password");
  if (role === "SUPER_ADMIN") redirect("/forbidden");

  const businessStatus = await getBusinessStatus();
  if (businessStatus === "PENDING") {
    redirect("/pending-approval");
  }
  if (businessStatus === "SUSPENDED") {
    redirect("/pending-approval?status=suspended");
  }
  if (businessStatus !== "ACTIVE") {
    redirect("/login?reason=session");
  }

  return <AppShell role={role}>{children}</AppShell>;
}
