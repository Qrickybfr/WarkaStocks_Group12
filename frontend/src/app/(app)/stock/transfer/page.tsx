import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Kebron
export default function Page() {
  return (
    <PlaceholderPage
      title="Transfer stock"
      description="Move stock between your depot and showroom."
      owner="Kebron"
      roles="Owner, Storekeeper"
      items={[
        "Form: from location, to location, product, quantity",
        "The same location cannot be chosen twice",
        "Show the available quantity at the source",
        "Confirm button, with a success message",
      ]}
    />
  );
}
