import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="Reports"
      description="Sales and stock reports."
      owner="Lensa"
      roles="Owner"
      items={[
        "Tabs: Sales and Stock",
        "Date range filter, charts and a table",
        "Export to CSV and PDF buttons",
      ]}
    />
  );
}
