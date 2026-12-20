import { redirect } from "next/navigation";
import { requireOwnerSettingsAccess } from "@/components/settings/require-owner-access";

export default async function NotificationsSettingsPage() {
  await requireOwnerSettingsAccess();
  redirect("/settings/inventory");
}
