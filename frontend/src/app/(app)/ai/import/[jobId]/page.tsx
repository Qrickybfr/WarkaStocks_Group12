import { redirect } from "next/navigation";

import { ReviewImportClient } from "@/components/import/ReviewImportClient";
import { getRole } from "@/lib/session";

interface PageProps {
  params: Promise<{ jobId: string }>;
}

export default async function Page({ params }: PageProps) {
  const role = await getRole();
  const { jobId } = await params;

  if (role !== "BUSINESS_ADMIN" && role !== "STOREKEEPER") {
    redirect("/forbidden");
  }

  return (
    <ReviewImportClient
      importId={jobId === "manual" ? null : jobId}
      doneHref={role === "STOREKEEPER" ? "/stock" : "/products"}
    />
  );
}
