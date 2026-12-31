import Link from "next/link";
import { formatDate, formatMoney } from "@/lib/formatters";
import type {
  OwnerDashboardForecast,
  OwnerDashboardPurchasing,
} from "@/types/reports";

const CARD =
  "min-w-0 rounded-2xl border border-[#eaecf0] bg-card p-5 shadow-xs sm:p-6";
const LINK =
  "text-xs font-semibold text-[#101828] hover:text-primary hover:underline";

export function PurchasingCard({ data }: { data: OwnerDashboardPurchasing }) {
  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#101828]">Purchase orders</h2>
        <Link href="/purchases" className={LINK}>
          See all
        </Link>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 text-xs">
        <div>
          <dt className="text-[#667085]">Open</dt>
          <dd className="mt-1 text-lg font-bold text-[#101828]">{data.openCount}</dd>
        </div>
        <div>
          <dt className="text-[#667085]">Still to arrive</dt>
          <dd className="mt-1 text-lg font-bold text-[#101828]">
            {formatMoney(data.outstandingValue)}
          </dd>
        </div>
        <div>
          <dt className="text-[#667085]">Overdue</dt>
          <dd
            className={
              data.overdueCount > 0
                ? "mt-1 text-lg font-bold text-danger"
                : "mt-1 text-lg font-bold text-[#101828]"
            }
          >
            {data.overdueCount}
          </dd>
        </div>
      </dl>
      {data.upcoming.length > 0 && (
        <ul className="mt-4 divide-y divide-[#f2f4f7] border-t border-[#f2f4f7]">
          {data.upcoming.map((order) => (
            <li
              key={order.id}
              className="flex items-center justify-between gap-3 py-2.5 text-xs last:pb-0"
            >
              <div className="min-w-0">
                <Link
                  href={`/purchases/${order.id}`}
                  className="font-medium text-[#101828] hover:underline"
                >
                  {order.poNumber}
                </Link>
                <p className="truncate text-[#667085]">
                  {order.supplierName}
                  {order.branchName && ` · ${order.branchName}`}
                </p>
              </div>
              <span
                className={
                  order.overdue
                    ? "shrink-0 font-semibold text-danger"
                    : "shrink-0 text-[#667085]"
                }
              >
                {order.expectedDate
                  ? `${order.overdue ? "Overdue, " : ""}${formatDate(order.expectedDate)}`
                  : "No date"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function RestockForecastCard({
  forecast,
}: {
  forecast: OwnerDashboardForecast | null;
}) {
  return (
    <section className={CARD}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#101828]">Restock forecast</h2>
        <Link href="/ai/restock" className={LINK}>
          Review
        </Link>
      </div>
      {forecast ? (
        <>
          <p className="mt-4 text-2xl font-bold tracking-tight text-[#101828]">
            {forecast.recommendedCount}{" "}
            <span className="text-xs font-medium text-[#667085]">
              {forecast.recommendedCount === 1 ? "product" : "products"} to reorder
            </span>
          </p>
          <p className="mt-2 text-xs text-[#667085]">
            {forecast.productsEvaluated} products checked across all branches,{" "}
            {formatDate(forecast.ranAt)}.
          </p>
        </>
      ) : (
        <p className="mt-4 text-xs text-[#667085]">
          The first forecast runs tonight. You can also run it now from Restock.
        </p>
      )}
    </section>
  );
}
