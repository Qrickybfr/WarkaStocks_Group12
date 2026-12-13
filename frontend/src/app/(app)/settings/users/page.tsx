import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Ezbel
export default function Page() {
  return (
    <PlaceholderPage
      title="Staff and access"
      description="Manage staff accounts and roles."
      owner="Ezbel"
      roles="Owner"
      items={[
        "Staff table: name, email, role, status",
        "Add a staff member (name, email, role, password of at least 10 characters)",
        "Change a role, deactivate or reactivate",
      ]}
    />
  );
}
