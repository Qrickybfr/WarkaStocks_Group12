import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Kebron
export default function Page() {
  return (
    <PlaceholderPage
      title="Restock"
      description="Products to reorder and how many."
      owner="Kebron"
      roles="Owner (approve), Storekeeper (view)"
      items={[
        "Cards: product, suggested quantity and a reason (for example: sells 3.2 a day, lead time 7 days, 4 on hand)",
        "Approve (choose a supplier, creates a draft purchase order) and Dismiss (reason) buttons, Owner only",
        "Weekly history and forecast chart",
        "Not enough history state for new products",
        "Optional second tab: Prepare for events with an Assumed or Historical badge",
      ]}
    />
  );
}
