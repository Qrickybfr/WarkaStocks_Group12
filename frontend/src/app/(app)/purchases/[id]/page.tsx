import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="Purchase order details"
      description="Issue, receive or cancel an order."
      owner="Lensa"
      roles="Owner, Storekeeper"
      items={[
        "Supplier, status and item lines (ordered and received)",
        "Issue button for drafts; Cancel only before anything is received",
        "Receive: expected quantities are pre-filled, edit what arrived, partial receipts allowed",
      ]}
    />
  );
}
