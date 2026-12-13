import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Ezbel
export default function Page() {
  return (
    <PlaceholderPage
      title="Business settings"
      description="Locations and stock rules."
      owner="Ezbel"
      roles="Owner"
      items={[
        "Locations list (showroom or depot) with an add form",
        "Stock rules: default low-stock threshold, default reorder level, default unit",
        "Restock settings and the holiday calendar are added here later (built by Kebron)",
        "Save changes and Cancel buttons",
      ]}
    />
  );
}
