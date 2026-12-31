import Link from "next/link";
import type { RecentOrderRow } from "@/components/dashboard/dashboard-data";
import { formatMoney } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export function RecentOrdersTable({ orders }: { orders: RecentOrderRow[] }) {
  return (
    <section className="min-w-0 rounded-2xl border border-[#eaecf0] bg-card shadow-xs">
      <div className="flex items-center justify-between border-b border-[#f2f4f7] px-5 py-4 sm:px-6">
        <h2 className="text-sm font-semibold text-[#101828]">Recent Orders</h2>
        <Link
          href="/orders"
          className="text-xs font-semibold text-[#101828] hover:text-primary hover:underline"
        >
          See all
        </Link>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#f2f4f7] bg-[#f9fafb] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
              <th className="px-5 py-3 sm:px-6">Order #</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-5 py-3 text-right sm:px-6">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f2f4f7] text-xs">
            {orders.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-6 text-center text-[#667085]">
                  No orders yet.
                </td>
              </tr>
            )}
            {orders.map((order) => (
              <tr key={order.orderNo} className="hover:bg-[#f9fafb]/70">
                <td className="px-5 py-3.5 font-semibold text-[#101828] sm:px-6">
                  {order.orderNo}
                </td>
                <td className="px-4 py-3.5 text-[#344054]">{order.customer}</td>
                <td className="px-4 py-3.5">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                      order.status === "PENDING" &&
                        "bg-warning-soft text-warning",
                      order.status === "CANCELLED" &&
                        "bg-muted text-muted-foreground",
                      order.status === "CONFIRMED" && "bg-info-soft text-info",
                      order.status === "FULFILLED" &&
                        "bg-success-soft text-success",
                    )}
                  >
                    {order.status}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-right font-semibold text-[#101828] sm:px-6">
                  {formatMoney(order.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
