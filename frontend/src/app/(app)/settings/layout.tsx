import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsTabs } from "@/components/settings/SettingsTabs";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Manage your workspace profile, team members, inventory rules, and security preferences."
      />
      <SettingsTabs />
      {children}
    </div>
  );
}
