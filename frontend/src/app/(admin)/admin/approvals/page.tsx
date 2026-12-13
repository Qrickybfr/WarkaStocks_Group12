import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Ezbel
export default function Page() {
  return (
    <PlaceholderPage
      title="Pending business requests"
      description="Review new registrations before they can sign in."
      owner="Ezbel"
      roles="Super Admin"
      items={[
        "Summary cards: pending, approved today, flagged or incomplete",
        "Filter bar: search, sector, status, date range, Export CSV",
        "Verification queue table: business, applicant, sector, status, view action",
        "Side panel with applicant and business details and Reject and Approve buttons",
      ]}
    />
  );
}
