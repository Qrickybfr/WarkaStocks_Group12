import { InventorySettings } from "@/components/settings/InventorySettings";
import { requireOwnerSettingsAccess } from "@/components/settings/require-owner-access";

// Owner: Ezbel
export default async function InventorySettingsPage() {
  await requireOwnerSettingsAccess();
  return <InventorySettings />;
}
