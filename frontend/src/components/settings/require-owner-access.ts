import { redirect } from "next/navigation";
import { getBusinessStatus, getRole } from "@/lib/session";

export async function requireOwnerSettingsAccess() {
  const role = await getRole();
  if (!role) redirect("/login");
  if (role !== "BUSINESS_ADMIN") redirect("/forbidden");

  const status = await getBusinessStatus();
  if (status !== "ACTIVE") {
    redirect(
      status === "SUSPENDED"
        ? "/pending-approval?status=suspended"
        : "/pending-approval",
    );
  }
}
