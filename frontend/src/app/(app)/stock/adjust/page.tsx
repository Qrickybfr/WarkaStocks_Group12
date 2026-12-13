import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Kebron
export default function Page() {
  return (
    <PlaceholderPage
      title="Adjust stock"
      description="Correct a count or record damaged stock."
      owner="Kebron"
      roles="Owner, Storekeeper"
      items={[
        "Form: product, location, type (count correction or damage), quantity",
        "A reason is required",
        "Stock cannot go below zero",
      ]}
    />
  );
}
