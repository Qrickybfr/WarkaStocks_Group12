"use client";

import { Check, CheckCircle2, X } from "lucide-react";
import { useState } from "react";
import { ToggleSwitch } from "@/components/settings/ToggleSwitch";
import { Button } from "@/components/ui/button";

const INITIAL_NOTIFICATIONS = {
  lowStockWarnings: true,
  outOfStockUrgent: true,
  stockReplenishment: true,
  purchaseOrderStatus: true,
  newSalesOrders: true,
  orderCancellations: false,
};

export function NotificationsSettings() {
  const [prefs, setPrefs] = useState(INITIAL_NOTIFICATIONS);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSavedNotice("Notification preferences saved.");
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bce3ce] bg-success-soft px-3 py-1 text-[11px] font-semibold text-success">
          <span className="size-1.5 rounded-full bg-success" />
          Sync Active &bull; Addis HQ
        </span>
      </div>

      {savedNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-xs font-medium text-success"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            <span>{savedNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setSavedNotice(null)}
            aria-label="Dismiss notice"
            className="cursor-pointer rounded p-1 hover:bg-black/5"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <form onSubmit={handleSave} className="max-w-3xl">
        {/* Activity Notifications */}
        <section className="rounded-xl border border-[#eaecf0] bg-card p-6 shadow-2xs">
          <div>
            <h2 className="text-base font-bold text-[#101828]">
              Activity Notifications
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              Choose which workspace activities trigger notifications.
            </p>
          </div>

          <div className="mt-5 space-y-5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                Inventory &amp; Stock Alerts
              </p>
              <div className="mt-2.5 divide-y divide-[#f2f4f7] rounded-xl border border-[#eaecf0] px-4">
                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#101828]">
                      Low-Stock Warnings
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Notify when any item falls below reorder threshold
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.lowStockWarnings}
                    onChange={(v) =>
                      setPrefs((p) => ({ ...p, lowStockWarnings: v }))
                    }
                    label="Low-Stock Warnings"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#101828]">
                      Out-of-Stock Urgent Alerts
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Immediate notification when inventory hits zero
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.outOfStockUrgent}
                    onChange={(v) =>
                      setPrefs((p) => ({ ...p, outOfStockUrgent: v }))
                    }
                    label="Out-of-Stock Urgent Alerts"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#101828]">
                      Stock Replenishment
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Notify when Goods Received Note (GRN) is posted
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.stockReplenishment}
                    onChange={(v) =>
                      setPrefs((p) => ({ ...p, stockReplenishment: v }))
                    }
                    label="Stock Replenishment"
                  />
                </div>
              </div>
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                Orders &amp; Purchasing
              </p>
              <div className="mt-2.5 divide-y divide-[#f2f4f7] rounded-xl border border-[#eaecf0] px-4">
                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#101828]">
                      Purchase Order Status
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Updates when orders are approved or delivered
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.purchaseOrderStatus}
                    onChange={(v) =>
                      setPrefs((p) => ({ ...p, purchaseOrderStatus: v }))
                    }
                    label="Purchase Order Status"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#101828]">
                      New Sales Orders
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Alert when new customer order is placed
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.newSalesOrders}
                    onChange={(v) =>
                      setPrefs((p) => ({ ...p, newSalesOrders: v }))
                    }
                    label="New Sales Orders"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 py-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#101828]">
                      Order Cancellations
                    </p>
                    <p className="text-[11px] text-[#667085]">
                      Immediate alert when an order is canceled or refunded
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.orderCancellations}
                    onChange={(v) =>
                      setPrefs((p) => ({ ...p, orderCancellations: v }))
                    }
                    label="Order Cancellations"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[#f2f4f7] pt-5">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setPrefs(INITIAL_NOTIFICATIONS);
                setSavedNotice(null);
              }}
              className="h-10 px-5 text-xs"
            >
              Discard
            </Button>
            <Button
              type="submit"
              className="h-10 bg-[#0d3b29] px-5 text-xs font-semibold hover:bg-primary"
            >
              <Check className="size-3.5" />
              <span>Save Preferences</span>
            </Button>
          </div>
        </section>
      </form>
    </div>
  );
}
