import { BusinessSettings } from "@/components/settings/BusinessSettings";
import { requireOwnerSettingsAccess } from "@/components/settings/require-owner-access";

// Owner: Ezbel
export default async function BusinessSettingsPage() {
  await requireOwnerSettingsAccess();
  return <BusinessSettings />;
}
