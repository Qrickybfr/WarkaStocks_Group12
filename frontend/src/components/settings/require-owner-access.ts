import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

export async function requireOwnerSettingsAccess() {
  const session = await getSession();
  if (!session) redirect("/select-role");
  if (session.role !== "BUSINESS_ADMIN") redirect("/forbidden");

  const status = session.business?.status;
  if (status !== "ACTIVE") {
    redirect(
      status === "SUSPENDED"
        ? "/pending-approval?status=suspended"
        : "/pending-approval",
    );
  }
}
