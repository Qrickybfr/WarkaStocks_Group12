import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getSession } from "@/lib/session";

export const instant = false;

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session) redirect("/select-role");
  if (session.mustChangePassword) redirect("/change-password");
  if (session.role !== "SUPER_ADMIN") redirect("/forbidden");

  return <AppShell role={session.role}>{children}</AppShell>;
}
