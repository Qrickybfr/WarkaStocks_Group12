import Link from "next/link";
import type {
  AttentionItem,
  CategoryMixItem,
} from "@/components/dashboard/dashboard-data";
import { canAccess } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/platform";

export function AttentionNeededCard({
  role,
  items,
  categories,
}: {
  role: Role;
  items: AttentionItem[];
  categories: CategoryMixItem[];
}) {
  return (
    <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-[#eaecf0] bg-card p-5 shadow-xs sm:p-6">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#101828]">
            Attention Needed
          </h2>
          {canAccess(role, "/ai/restock") && (
            <Link
              href="/ai/restock"
              className="text-xs font-semibold text-[#101828] hover:text-primary hover:underline"
            >
              See all
            </Link>
          )}
        </div>

        {items.length === 0 && (
          <p className="mt-4 text-xs text-[#667085]">
            No products are low or out of stock.
          </p>
        )}
        <ul className="mt-4 divide-y divide-[#f2f4f7]">
          {items.map((item) => {
            const isOut = item.left === 0;
            return (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-[#101828]">
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-[#98a2b3]">
                    {item.sku}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 text-xs font-semibold",
                    isOut ? "text-destructive" : "text-[#d97706]",
                  )}
                >
                  {item.left} left
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {categories.length > 0 && (
      <div className="mt-5 border-t border-[#f2f4f7] pt-4">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
          Category Mix
        </p>

        <div className="mt-3 space-y-3">
          {categories.map((cat) => (
            <div key={cat.label}>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-[#344054]">{cat.label}</span>
                <span className="shrink-0 font-semibold text-[#101828]">
                  {cat.percent}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#eef2f6]">
                <div
                  className="h-full rounded-full bg-[#0b4b33]"
                  style={{ width: `${cat.percent}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      )}
    </section>
  );
}
