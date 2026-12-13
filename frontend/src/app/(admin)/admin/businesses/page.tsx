import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Ezbel
export default function Page() {
  return (
    <PlaceholderPage
      title="Businesses"
      description="Approve, suspend or reactivate business accounts."
      owner="Ezbel"
      roles="Super Admin"
      items={[
        "List of businesses with name, status (Pending, Active, Suspended) and registration date",
        "Search and a status filter",
        "Approve, Suspend and Reactivate buttons with a confirmation",
        "Show status only: never any sales or stock figures",
      ]}
    />
  );
}
