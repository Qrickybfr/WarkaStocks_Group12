import { SecuritySettings } from "@/components/settings/SecuritySettings";
import { requireOwnerSettingsAccess } from "@/components/settings/require-owner-access";

// Owner: Ezbel
export default async function SecuritySettingsPage() {
  await requireOwnerSettingsAccess();
  return <SecuritySettings />;
}
