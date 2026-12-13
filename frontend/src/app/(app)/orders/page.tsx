import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Lensa
export default function Page() {
  return (
    <PlaceholderPage
      title="Orders"
      description="All sales orders."
      owner="Lensa"
      roles="Owner, Sales Rep"
      items={[
        "Orders table: order number, customer, date, total, status (Confirmed, Complete)",
        "Filters: status and date range; pagination",
        "New sale button",
      ]}
    />
  );
}
