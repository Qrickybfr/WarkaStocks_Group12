import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="Purchase orders"
      description="Manage procurement and incoming deliveries."
      owner="Lensa"
      roles="Owner, Storekeeper"
      items={[
        "Status tabs: All, Draft, Issued, Partially received, Received, Cancelled",
        "Filters: supplier and date range; Export CSV; New purchase order button",
        "Table: PO number, supplier, order date, expected date, quantity, amount, status badge",
        "Suppliers list with add (name, phone, lead time)",
      ]}
    />
  );
}
