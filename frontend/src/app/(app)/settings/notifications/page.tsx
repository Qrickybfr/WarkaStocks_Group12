import { NotificationsSettings } from "@/components/settings/NotificationsSettings";
import { requireOwnerSettingsAccess } from "@/components/settings/require-owner-access";

// Owner: Ezbel
export default async function NotificationsSettingsPage() {
  await requireOwnerSettingsAccess();
  return <NotificationsSettings />;
}
