"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { type RecentOrderRow } from "@/components/dashboard/dashboard-data";
import { PageHeader } from "@/components/layout/PageHeader";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/formatters";
import { useCustomers } from "@/lib/hooks/commerce/use-customers";
import { useOrders } from "@/lib/hooks/commerce/use-orders";
import { cn } from "@/lib/utils";

type StatusFilter = "ALL" | RecentOrderRow["status"];

export function OwnerOrdersView() {
  const ordersQuery = useOrders();
  const customersQuery = useCustomers();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const orders: RecentOrderRow[] = useMemo(() => {
    const customers = customersQuery.data ?? [];
    return (ordersQuery.data ?? []).map((order) => ({
      orderNo: order.orderNo,
      customer:
        customers.find((c) => c.id === order.customerId)?.name ??
        "Walk-in customer",
      status: order.status === "COMPLETE" ? "FULFILLED" : "CONFIRMED",
      amount: formatMoney(order.total),
    }));
  }, [ordersQuery.data, customersQuery.data]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== "ALL" && order.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        order.orderNo.toLowerCase().includes(query) ||
        order.customer.toLowerCase().includes(query)
      );
    });
  }, [orders, search, statusFilter]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Orders"
        description="View-only overview of customer sales orders, amounts, and status."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order # or customer..."
            aria-label="Search orders"
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {(["ALL", "CONFIRMED", "FULFILLED"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={cn(
                "cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                statusFilter === status
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card text-muted-foreground hover:bg-accent",
              )}
            >
              {status === "ALL" ? "All" : status}
            </button>
          ))}
        </div>
      </div>

      <section className="min-w-0 rounded-2xl border border-[#eaecf0] bg-card shadow-xs">
        <div className="flex items-center justify-between border-b border-[#f2f4f7] px-5 py-4 sm:px-6">
          <h2 className="text-sm font-semibold text-[#101828]">Sales Orders</h2>
          <span className="text-xs font-medium text-[#667085]">
            {filteredOrders.length} total
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#f2f4f7] bg-[#f9fafb] text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
                <th className="px-5 py-3 sm:px-6">Order #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-5 py-3 text-right sm:px-6">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f4f7] text-xs">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-5 py-8 text-center text-sm text-muted-foreground sm:px-6"
                  >
                    No orders match your filter.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.orderNo} className="hover:bg-[#f9fafb]/70">
                    <td className="px-5 py-3.5 font-semibold text-[#101828] sm:px-6">
                      {order.orderNo}
                    </td>
                    <td className="px-4 py-3.5 text-[#344054]">
                      {order.customer}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-[#101828]">
                      {order.amount}
                    </td>
                    <td className="px-5 py-3.5 text-right sm:px-6">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                          order.status === "CONFIRMED" &&
                            "bg-info-soft text-info",
                          order.status === "FULFILLED" &&
                            "bg-success-soft text-success",
                        )}
                      >
                        {order.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

