import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Ezbel
export default function Page() {
  return (
    <PlaceholderPage
      title="Dashboard"
      description="Key numbers for your business at a glance."
      owner="Ezbel"
      roles="Owner"
      items={[
        "Cards: product count, low stock, orders not yet complete, sales today",
        "Sales chart (line or bar) with a date range switch",
        "Low-stock list with a link to the Restock page",
        "Recent orders list",
      ]}
    />
  );
}
