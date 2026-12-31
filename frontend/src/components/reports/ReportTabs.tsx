import Link from "next/link";
import { cn } from "@/lib/utils";

export type ReportTab = "overview" | "sales" | "purchases" | "stock";

const TABS: { id: ReportTab; label: string; href: string }[] = [
  { id: "overview", label: "Overview", href: "/reports/overview" },
  { id: "sales", label: "Sales", href: "/reports?view=sales" },
  { id: "purchases", label: "Purchases", href: "/reports?view=purchases" },
  { id: "stock", label: "Stock", href: "/reports?view=stock" },
];

export function ReportTabs({ active }: { active: ReportTab }) {
  return (
    <nav
      aria-label="Reports"
      className="mb-5 flex gap-1 overflow-x-auto border-b border-border print:hidden"
    >
      {TABS.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === active ? "page" : undefined}
          className={cn(
            "-mb-px flex min-h-11 items-center border-b-2 px-4 text-sm font-medium transition-colors",
            tab.id === active
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
