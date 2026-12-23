import { StaffManagement } from "@/components/settings/StaffManagement";
import { requireOwnerSettingsAccess } from "@/components/settings/require-owner-access";

// Owner: Ezbel
export default async function StaffSettingsPage() {
  await requireOwnerSettingsAccess();
  return <StaffManagement />;
}
