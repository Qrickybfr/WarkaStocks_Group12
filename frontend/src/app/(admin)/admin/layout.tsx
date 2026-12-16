import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getRole } from "@/lib/session";

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const role = await getRole();
  if (!role) redirect("/login");
  if (role !== "SUPER_ADMIN") redirect("/forbidden");
  return <AppShell role={role}>{children}</AppShell>;
}
