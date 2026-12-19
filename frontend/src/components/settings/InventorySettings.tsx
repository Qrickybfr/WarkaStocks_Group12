"use client";

import { Check, CheckCircle2, ChevronDown, ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { ToggleSwitch } from "@/components/settings/ToggleSwitch";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const INITIAL_INVENTORY = {
  lowStockThreshold: "10",
  reorderLevel: "25",
  measurementUnit: "Pieces (Pcs)",
  trackingMethod: "FIFO (First-In, First-Out)",
  defaultWarehouse: "Bole Main Warehouse - Addis Ababa",
  lowStockAlerts: true,
  outOfStockLockout: true,
  autoNotifyStorekeeper: true,
  strictNegativeGuard: true,
};

export function InventorySettings() {
  const [settings, setSettings] = useState(INITIAL_INVENTORY);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSavedNotice("Inventory rules and alert policies have been saved.");
  }

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#bce3ce] bg-success-soft px-3 py-1 text-[11px] font-semibold text-success">
          <span className="size-1.5 rounded-full bg-success" />
          Policy: Active &amp; Compliant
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

      <form
        onSubmit={handleSave}
        className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]"
      >
        {/* Left Card: Inventory & Stock Rules */}
        <section className="rounded-xl border border-[#eaecf0] bg-card p-6 shadow-2xs">
          <div>
            <h2 className="text-base font-bold text-[#101828]">
              Inventory &amp; Stock Rules
            </h2>
            <p className="mt-1 text-xs text-[#667085]">
              Configure default threshold metrics and stock tracking methods
              across catalog items.
            </p>
          </div>

          <div className="mt-5 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="inv-threshold">
                  Default Low-Stock Alert Threshold
                </Label>
                <div className="mt-1.5 flex h-11 items-center overflow-hidden rounded-lg border border-input bg-[#f8f9fc] focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-ring/20">
                  <input
                    id="inv-threshold"
                    type="number"
                    min={0}
                    value={settings.lowStockThreshold}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        lowStockThreshold: e.target.value,
                      }))
                    }
                    className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-sm font-medium text-foreground outline-none"
                  />
                  <span className="px-3.5 text-xs text-[#667085]">Units</span>
                </div>
                <p className="mt-1 text-[11px] text-[#98a2b3]">
                  Triggers system-wide low-stock warnings.
                </p>
              </div>

              <div>
                <Label htmlFor="inv-reorder">Default Reorder Level</Label>
                <div className="mt-1.5 flex h-11 items-center overflow-hidden rounded-lg border border-input bg-[#f8f9fc] focus-within:border-primary focus-within:bg-card focus-within:ring-2 focus-within:ring-ring/20">
                  <input
                    id="inv-reorder"
                    type="number"
                    min={0}
                    value={settings.reorderLevel}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        reorderLevel: e.target.value,
                      }))
                    }
                    className="h-full min-w-0 flex-1 bg-transparent px-3.5 text-sm font-medium text-foreground outline-none"
                  />
                  <span className="px-3.5 text-xs text-[#667085]">Units</span>
                </div>
                <p className="mt-1 text-[11px] text-[#98a2b3]">
                  Recommended restock level in purchase drafts.
                </p>
              </div>
            </div>

            <div>
              <Label htmlFor="inv-unit">Default Measurement Unit</Label>
              <div className="relative mt-1.5">
                <select
                  id="inv-unit"
                  value={settings.measurementUnit}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      measurementUnit: e.target.value,
                    }))
                  }
                  className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-[#f8f9fc] pl-3.5 pr-9 text-sm text-foreground outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20"
                >
                  <option value="Pieces (Pcs)">Pieces (Pcs)</option>
                  <option value="Cartons (Ctn)">Cartons (Ctn)</option>
                  <option value="Kilograms (Kg)">Kilograms (Kg)</option>
                  <option value="Litres (L)">Litres (L)</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]" />
              </div>
              <p className="mt-1 text-[11px] text-[#98a2b3]">
                Standard base measurement applied to newly registered inventory
                SKUs.
              </p>
            </div>

            <div>
              <Label htmlFor="inv-method">Stock Tracking Method</Label>
              <div className="relative mt-1.5">
                <select
                  id="inv-method"
                  value={settings.trackingMethod}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      trackingMethod: e.target.value,
                    }))
                  }
                  className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-[#f8f9fc] pl-3.5 pr-9 text-sm text-foreground outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20"
                >
                  <option value="FIFO (First-In, First-Out)">
                    FIFO (First-In, First-Out)
                  </option>
                  <option value="LIFO (Last-In, First-Out)">
                    LIFO (Last-In, First-Out)
                  </option>
                  <option value="Weighted Average Cost">
                    Weighted Average Cost
                  </option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]" />
              </div>
              <p className="mt-1 text-[11px] text-[#98a2b3]">
                Accounting valuation principle used during order fulfillment and
                cost-of-goods calculation.
              </p>
            </div>

            <div>
              <Label htmlFor="inv-warehouse">
                Default Fulfillment Warehouse
              </Label>
              <div className="relative mt-1.5">
                <select
                  id="inv-warehouse"
                  value={settings.defaultWarehouse}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      defaultWarehouse: e.target.value,
                    }))
                  }
                  className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-[#f8f9fc] pl-3.5 pr-9 text-sm text-foreground outline-none focus:border-primary focus:bg-card focus:ring-2 focus:ring-ring/20"
                >
                  <option value="Bole Main Warehouse - Addis Ababa">
                    Bole Main Warehouse - Addis Ababa
                  </option>
                  <option value="Merkato Showroom">Merkato Showroom</option>
                  <option value="Piassa Depot">Piassa Depot</option>
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#667085]" />
              </div>
              <p className="mt-1 text-[11px] text-[#98a2b3]">
                Primary depot for customer dispatches when no specific branch
                routing is designated.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[#f2f4f7] pt-5">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSettings(INITIAL_INVENTORY);
                setSavedNotice(null);
              }}
              className="h-10 px-5 text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="h-10 bg-[#0d3b29] px-5 text-xs font-semibold hover:bg-primary"
            >
              <Check className="size-3.5" />
              <span>Save Changes</span>
            </Button>
          </div>
        </section>

        {/* Right Column */}
        <div className="space-y-5">
          <section className="rounded-xl border border-[#eaecf0] bg-card p-6 shadow-2xs">
            <h2 className="text-sm font-bold text-[#101828]">
              Automated Alerts
            </h2>
            <p className="mt-0.5 text-xs text-[#667085]">
              Enable instant notifications for inventory events.
            </p>

            <div className="mt-4 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#101828]">
                    Low-Stock Alerts
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    Real-time alerts when SKU drops below threshold.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.lowStockAlerts}
                  onChange={(v) =>
                    setSettings((s) => ({ ...s, lowStockAlerts: v }))
                  }
                  label="Low-Stock Alerts"
                />
              </div>

              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#101828]">
                    Out-of-Stock Lockout
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    Prevent dispatching zero-quantity SKUs.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.outOfStockLockout}
                  onChange={(v) =>
                    setSettings((s) => ({ ...s, outOfStockLockout: v }))
                  }
                  label="Out-of-Stock Lockout"
                />
              </div>

              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#101828]">
                    Auto-Notify Storekeeper
                  </p>
                  <p className="text-[11px] text-[#667085]">
                    Dispatches task emails when items dip.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.autoNotifyStorekeeper}
                  onChange={(v) =>
                    setSettings((s) => ({ ...s, autoNotifyStorekeeper: v }))
                  }
                  label="Auto-Notify Storekeeper"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[#eaecf0] bg-card p-6 shadow-2xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" />
              <h2 className="text-sm font-bold text-[#101828]">
                Negative Stock Guard
              </h2>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#667085]">
              Maintained for audit compliance under Ethiopian VAT &amp; tax
              regulations. Disabling allows unconfirmed backorders when physical
              stock balance is insufficient.
            </p>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#f2f4f7] pt-4">
              <div>
                <p className="text-xs font-semibold text-[#101828]">
                  Strict Prevention
                </p>
                <p className="text-[11px] text-[#667085]">
                  Block non-physical stock allocations
                </p>
              </div>
              <ToggleSwitch
                checked={settings.strictNegativeGuard}
                onChange={(v) =>
                  setSettings((s) => ({ ...s, strictNegativeGuard: v }))
                }
                label="Strict Prevention"
              />
            </div>
          </section>
        </div>
      </form>
    </div>
  );
}
