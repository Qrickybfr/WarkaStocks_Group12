import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Ezbel
export default function Page() {
  return (
    <PlaceholderPage
      title="Welcome back"
      description="Platform overview for the Super Admin."
      owner="Ezbel"
      roles="Super Admin"
      items={[
        "Four stat cards: total registered, pending review, approved, declined",
        "Registrations over time chart with a period switch (1M, 3M, 6M, 1Y)",
        "Priority filings list with status badges and a button to open the approval queue",
        "Recent business filings table with status and a Show 5 of N footer",
        "Privacy note: the Super Admin sees account status only, never a business's sales or stock",
      ]}
    />
  );
}
