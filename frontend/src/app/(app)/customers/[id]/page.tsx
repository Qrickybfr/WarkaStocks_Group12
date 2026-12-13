import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="Customer profile"
      description="Contact details and order history."
      owner="Lensa"
      roles="Owner, Sales Rep"
      items={[
        "Profile card with contact details and an edit button",
        "Order history table with a link to each order",
      ]}
    />
  );
}
