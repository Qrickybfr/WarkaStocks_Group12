import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { StockProvider } from "@/lib/hooks/inventory/use-stocks";
import { canAccess } from "@/lib/permissions";
import { getSessionOrStatus } from "@/lib/session";

export const instant = false;

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { session, businessSuspended } = await getSessionOrStatus();
  if (businessSuspended) redirect("/pending-approval?status=suspended");
  if (!session) redirect("/select-role");
  if (session.mustChangePassword) redirect("/change-password");
  if (session.role === "SUPER_ADMIN") redirect("/forbidden");

  const businessStatus = session.business?.status;
  if (businessStatus === "PENDING") {
    redirect("/pending-approval");
  }
  if (businessStatus === "SUSPENDED") {
    redirect("/pending-approval?status=suspended");
  }
  if (businessStatus !== "ACTIVE") {
    redirect("/select-role");
  }

  const pathname = (await headers()).get("x-pathname");
  if (pathname && !canAccess(session.role, pathname)) {
    redirect("/forbidden");
  }

  return (
    <StockProvider>
      <AppShell
        role={session.role}
        realRole={session.realRole ?? session.role}
        realRoles={session.realRoles}
        userName={session.userName ?? null}
        businessName={session.business?.name ?? null}
        businessId={session.business?.id ?? null}
        businessStatus={session.business?.status ?? null}
        locationId={session.locationId ?? null}
      >
        {children}
      </AppShell>
    </StockProvider>
  );
}
