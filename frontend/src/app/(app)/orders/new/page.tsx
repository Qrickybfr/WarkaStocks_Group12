import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="New sale"
      description="Record a sale in under two minutes."
      owner="Lensa"
      roles="Owner, Sales Rep"
      items={[
        "Product search (finds by name or SKU) and one tap to add a line",
        "Quantity stepper on each line and a live total in ETB",
        "Optional customer picker with quick add (name and phone)",
        "One Confirm sale button; a line over stock turns red and shows the available quantity",
      ]}
    />
  );
}
