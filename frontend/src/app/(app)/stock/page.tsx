import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Kebron
export default function Page() {
  return (
    <PlaceholderPage
      title="Stock"
      description="Stock levels by location and every movement."
      owner="Kebron"
      roles="Owner, Storekeeper, Sales Rep (levels only)"
      items={[
        "Levels table by product and location with a low-stock badge",
        "Location filter",
        "Movements tab: date, product, type, quantity, note (hidden from Sales Rep)",
        "Buttons to Transfer and Adjust (hidden from Sales Rep)",
      ]}
    />
  );
}
