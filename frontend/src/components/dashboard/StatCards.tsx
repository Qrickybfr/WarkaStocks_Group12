import {
  AlertTriangle,
  ArrowRight,
  Box,
  DollarSign,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import type { DashboardStat } from "@/components/dashboard/dashboard-data";
import { formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const STAT_ICONS = {
  "stock-value": DollarSign,
  "active-skus": Box,
  "low-stock": AlertTriangle,
  "order-revenue": TrendingUp,
} as const;

export function StatCards({ stats }: { stats: DashboardStat[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat) => {
        const Icon =
          STAT_ICONS[stat.id as keyof typeof STAT_ICONS] ?? TrendingUp;

        return (
          <div
            key={stat.id}
            className="rounded-2xl border border-[#eaecf0] bg-card p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-medium text-[#667085]">
                {stat.label}
              </span>
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-lg",
                  stat.tone === "success" && "bg-success-soft text-success",
                  stat.tone === "warning" && "bg-warning-soft text-warning",
                  stat.tone === "neutral" && "bg-[#f2f4f7] text-[#475467]",
                )}
              >
                <Icon className="size-4" />
              </span>
            </div>

            <div className="mt-3 flex items-baseline gap-1.5">
              <span
                className={cn(
                  "text-2xl font-bold tracking-tight",
                  stat.tone === "warning" ? "text-[#d97706]" : "text-[#101828]",
                )}
              >
                {stat.unit === "ETB" ? formatMoney(stat.value) : stat.value}
              </span>
              {stat.unit && stat.unit !== "ETB" && (
                <span className="text-xs font-medium text-[#667085]">
                  {stat.unit}
                </span>
              )}
            </div>

            <div className="mt-2">
              {stat.href ? (
                <Link
                  href={stat.href}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#d97706] hover:underline"
                >
                  <span>{stat.subtitle}</span>
                  <ArrowRight className="size-3" />
                </Link>
              ) : (
                <p
                  className={cn(
                    "inline-flex items-center gap-1 text-xs font-medium",
                    stat.id === "stock-value"
                      ? "text-success"
                      : "text-[#667085]",
                  )}
                >
                  {stat.id === "stock-value" && (
                    <TrendingUp className="size-3" />
                  )}
                  <span>{stat.subtitle}</span>
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
