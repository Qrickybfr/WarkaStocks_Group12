import {
  ArrowRight,
  Ban,
  Building2,
  CheckCircle2,
  Clock,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface AdminSummaryCounts {
  totalBusinesses: number;
  pendingApplications: number;
  approvedBusinesses: number;
  suspendedBusinesses: number;
}

export function AdminStatCards({ counts }: { counts: AdminSummaryCounts }) {
  const cards = [
    {
      id: "total",
      label: "Total Businesses",
      value: counts.totalBusinesses.toLocaleString(),
      trend: "+12% from last month",
      Icon: Building2,
      tone: "primary" as const,
      highlight: false,
    },
    {
      id: "pending",
      label: "Pending Applications",
      value: counts.pendingApplications.toLocaleString(),
      trend: "+8% new submissions",
      Icon: Clock,
      tone: "warning" as const,
      highlight: true,
      href: "/admin/approvals",
      ctaLabel: "Queue",
    },
    {
      id: "approved",
      label: "Approved Businesses",
      value: counts.approvedBusinesses.toLocaleString(),
      trend: "+15% from last month",
      Icon: CheckCircle2,
      tone: "success" as const,
      highlight: false,
    },
    {
      id: "suspended",
      label: "Suspended Businesses",
      value: counts.suspendedBusinesses.toLocaleString(),
      trend: "Compliance monitoring",
      Icon: Ban,
      tone: "danger" as const,
      highlight: false,
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const Icon = card.Icon;
        return (
          <div
            key={card.id}
            className={cn(
              "rounded-2xl border bg-card p-5 shadow-xs transition-shadow hover:shadow-sm",
              card.highlight
                ? "border-primary/40 ring-1 ring-primary/15"
                : "border-[#eaecf0]",
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-[#667085]">
                  {card.label}
                </span>
                {card.highlight && (
                  <span className="rounded bg-[#0d3b29] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    Action
                  </span>
                )}
              </div>

              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg",
                  card.tone === "primary" && "bg-secondary text-primary",
                  card.tone === "warning" && "bg-warning-soft text-warning",
                  card.tone === "success" && "bg-success-soft text-success",
                  card.tone === "danger" && "bg-danger-soft text-danger",
                )}
              >
                <Icon className="size-4" />
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#101828]">
                {card.value}
              </span>
              {card.href && card.ctaLabel && (
                <Link
                  href={card.href}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  <span>{card.ctaLabel}</span>
                  <ArrowRight className="size-3" />
                </Link>
              )}
            </div>

            <div className="mt-2.5 flex items-center gap-1.5 text-xs">
              {card.tone !== "danger" && (
                <span className="inline-flex items-center gap-1 rounded bg-success-soft px-1.5 py-0.5 text-[11px] font-semibold text-success">
                  <TrendingUp className="size-3" />
                  <span>{card.trend.split(" ")[0]}</span>
                </span>
              )}
              <span className="text-[#667085]">
                {card.tone === "danger"
                  ? card.trend
                  : card.trend.split(" ").slice(1).join(" ")}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
