import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Kebron
export default function Page() {
  return (
    <PlaceholderPage
      title="Products"
      description="Your product catalogue."
      owner="Kebron"
      roles="Owner, Storekeeper, Sales Rep (view only)"
      items={[
        "Search box with category and low-stock filters",
        "Products table: SKU, name, unit, price, stock, status",
        "Add and edit in a side drawer; deactivate instead of delete",
        "Sales Rep sees the list only, no add or edit buttons",
      ]}
    />
  );
}
