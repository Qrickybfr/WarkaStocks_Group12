import { PublicFooter } from "@/components/public/PublicFooter";
import { PublicNavbar } from "@/components/public/PublicNavbar";
import { ROLE_HOME } from "@/lib/permissions";
import { getSession } from "@/lib/session";

export const instant = false;

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  const dashboardHref =
    session && session.role !== "BUSINESS_ADMIN"
      ? ROLE_HOME[session.role]
      : session?.business?.status === "ACTIVE"
        ? ROLE_HOME.BUSINESS_ADMIN
        : null;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicNavbar dashboardHref={dashboardHref} />
      <main className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}
