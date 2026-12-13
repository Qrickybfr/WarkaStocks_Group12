import { PlaceholderPage } from "@/components/layout/PlaceholderPage";

// Owner: Kebron
export default function Page() {
  return (
    <PlaceholderPage
      title="Import stock from a photo"
      description="Take a photo of a stock record and review the result before saving."
      owner="Kebron"
      roles="Owner, Storekeeper"
      items={[
        "Take a photo or choose one from the gallery (JPEG, PNG or WebP, up to 5 MB)",
        "Thumbnail and a Reading your photo message while it works",
        "Option to enter products manually if the AI is unavailable",
        "Goes to the review page when ready",
      ]}
    />
  );
}
