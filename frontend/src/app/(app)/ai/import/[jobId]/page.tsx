import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Kebron
export default function Page() {
  return (
    <PlaceholderPage
      title="Review imported rows"
      description="Check and fix the rows before anything is saved."
      owner="Kebron"
      roles="Owner, Storekeeper"
      items={[
        "Editable table: name, quantity, unit, match, confidence",
        "Rows under 0.7 confidence get a red badge; quantity must be filled",
        "New products need SKU, price and cost",
        "Add and delete rows; flag duplicates",
        "Sticky Confirm N rows button, plus Reject",
      ]}
    />
  );
}
