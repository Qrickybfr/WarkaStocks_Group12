import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="New purchase order"
      description="Order stock from a supplier."
      owner="Lensa"
      roles="Owner, Storekeeper"
      items={[
        "Supplier picker and expected date",
        "Item lines: product, quantity, unit cost; add and remove lines",
        "Save as draft",
      ]}
    />
  );
}
