import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Ezbel
export default function Page() {
  return (
    <PlaceholderPage
      title="Ask your stock"
      description="Ask questions about your stock in plain language (optional feature)."
      owner="Ezbel"
      roles="Owner"
      items={[
        "Message list and a send box (send disabled while a reply is pending)",
        "Three suggested question chips",
        "Each answer shows a collapsible data table and a Data as of time",
        "Plain text only, no HTML rendering; show a short retry message when the AI is unavailable",
      ]}
    />
  );
}
