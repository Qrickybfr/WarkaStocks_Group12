import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoadingState } from "@/components/feedback/LoadingState";
import { PageHeader } from "@/components/layout/PageHeader";
import {
  ReportsContainer,
  type ReportViewType,
} from "@/components/reports/ReportsContainer";
import { ReportTabs } from "@/components/reports/ReportTabs";
import { getRole } from "@/lib/session";

const HEADINGS: Record<ReportViewType, { title: string; description: string }> = {
  sales: {
    title: "Sales report",
    description: "Sales revenue, order volume, and top-selling products.",
  },
  purchases: {
    title: "Purchase report",
    description: "What was ordered from suppliers, what arrived, and what is overdue.",
  },
  stock: {
    title: "Stock report",
    description: "Inventory levels, low-stock items, and valuation across locations.",
  },
};

async function ReportsContent({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const role = await getRole();
  if (!role) redirect("/login");
  if (role !== "BUSINESS_ADMIN" && role !== "STOREKEEPER") {
    redirect("/forbidden");
  }

  const { view } = await searchParams;
  const allowed: ReportViewType[] =
    role === "STOREKEEPER" ? ["stock"] : ["sales", "purchases", "stock"];
  const current = allowed.find((v) => v === view);
  if (!current) redirect(`/reports?view=${allowed[0]}`);

  return (
    <div>
      <PageHeader {...HEADINGS[current]} />
      {role === "BUSINESS_ADMIN" && <ReportTabs active={current} />}
      <ReportsContainer key={current} view={current} />
    </div>
  );
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  return (
    <Suspense fallback={<LoadingState message="Loading report..." />}>
      <ReportsContent searchParams={searchParams} />
    </Suspense>
  );
}
