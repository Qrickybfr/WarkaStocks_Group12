import { PageHeader } from "@/components/layout/PageHeader";
import { SettingsDirtyProvider } from "@/components/settings/SettingsDirtyContext";
import { SettingsTabs } from "@/components/settings/SettingsTabs";

export default function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SettingsDirtyProvider>
      <div>
        <PageHeader
          title="Settings"
          description="Manage your business profile, branches, team access, stock defaults, and account."
        />
        <SettingsTabs />
        {children}
      </div>
    </SettingsDirtyProvider>
  );
}
