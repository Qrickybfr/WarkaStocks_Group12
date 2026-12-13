import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="Customers"
      description="Your customers."
      owner="Lensa"
      roles="Owner, Sales Rep"
      items={[
        "Customers table: name, phone, email, address",
        "Add and edit customer (name, phone, email, address)",
        "Search",
      ]}
    />
  );
}
