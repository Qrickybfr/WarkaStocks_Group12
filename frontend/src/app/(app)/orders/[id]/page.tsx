import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="Order details"
      description="One order with its items."
      owner="Lensa"
      roles="Owner, Sales Rep"
      items={[
        "Order number, customer, date and status",
        "Items table with unit price and line total, and the order total",
        "Mark complete button for Confirmed orders",
      ]}
    />
  );
}
