"use client";

import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { getErrorMessage } from "@/lib/errors";
import { formatDateTime, formatQuantity } from "@/lib/formatters";
import { usePurchaseDeliveries } from "@/lib/hooks/commerce/use-purchases";

/** What arrived each time, who received it, and what was wrong with it. */
export function PurchaseDeliveries({ orderId }: { orderId: string }) {
  const { data, error } = usePurchaseDeliveries(orderId);

  if (error) return <ErrorMessage message={getErrorMessage(error)} />;
  if (!data || data.length === 0) return null;

  return (
    <section
      aria-labelledby="deliveries-title"
      className="rounded-xl border border-border bg-card p-5 shadow-xs"
    >
      <h3
        id="deliveries-title"
        className="text-base font-semibold text-foreground"
      >
        Deliveries
      </h3>
      <ol className="mt-3 divide-y divide-border">
        {data.map((delivery) => (
          <li key={delivery.id} className="space-y-2 py-3 text-sm last:pb-0">
            <p className="text-muted-foreground">
              {formatDateTime(delivery.receivedAt)} · Received by{" "}
              <span className="font-medium text-foreground">
                {delivery.receivedByName}
              </span>
            </p>
            <ul className="space-y-1">
              {delivery.items.map((item) => (
                <li
                  key={item.itemId}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1"
                >
                  <span className="font-medium text-foreground">
                    {item.productName}
                  </span>
                  <span className="tabular-nums">
                    {formatQuantity(item.quantity)} added to stock
                  </span>
                  {item.damagedQuantity > 0 && (
                    <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-semibold text-danger">
                      {formatQuantity(item.damagedQuantity)} damaged
                    </span>
                  )}
                  {item.extraQuantity > 0 && (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning">
                      {formatQuantity(item.extraQuantity)} extra
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {delivery.note && (
              <p className="whitespace-pre-wrap break-words text-foreground">
                Note: {delivery.note}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
