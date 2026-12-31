"use client";

import { Check, Search, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { ErrorMessage } from "@/components/feedback/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import type { Customer } from "@/types/commerce";

interface CustomerPickerProps {
  customers: Customer[];
  selectedCustomerId: string | null;
  onSelectCustomer: (customerId: string | null) => void;
  onCreateCustomer?: (input: {
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
  }) => Promise<Customer> | Customer;
}

export function CustomerPicker({
  customers,
  selectedCustomerId,
  onSelectCustomer,
  onCreateCustomer,
}: CustomerPickerProps) {
  const [search, setSearch] = useState("");
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newAddress, setNewAddress] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return customers;
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(query) ||
        (customer.phone ?? "").toLowerCase().includes(query),
    );
  }, [customers, search]);

  async function handleQuickAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = newName.trim();
    const trimmedPhone = newPhone.trim();
    if (!trimmedName) {
      setCreateError("Customer name is required.");
      return;
    }
    if (!trimmedPhone) {
      setCreateError("Phone number is required.");
      return;
    }
    if (!/^[0-9+\-\s]+$/.test(trimmedPhone)) {
      setCreateError(
        "Enter a valid phone number (7 to 15 digits; +, - and spaces allowed).",
      );
      return;
    }
    const digits = trimmedPhone.replace(/\D/g, "").length;
    if (digits < 7 || digits > 15) {
      setCreateError(
        "Enter a valid phone number (7 to 15 digits; +, - and spaces allowed).",
      );
      return;
    }
    if (!onCreateCustomer) return;

    setCreateError(null);
    setCreating(true);
    try {
      const created = await onCreateCustomer({
        name: trimmedName,
        phone: trimmedPhone,
        email: newEmail.trim() || undefined,
        address: newAddress.trim() || undefined,
        notes: newNotes.trim() || undefined,
      });
      onSelectCustomer(created.id);
      setNewName("");
      setNewPhone("");
      setNewEmail("");
      setNewAddress("");
      setNewNotes("");
      setQuickAddOpen(false);
    } catch (error) {
      setCreateError(
        error instanceof Error && error.message
          ? error.message
          : getErrorMessage(error),
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Customer</h2>
        {onCreateCustomer && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setCreateError(null);
              setQuickAddOpen((prev) => !prev);
            }}
          >
            <UserPlus className="size-4" aria-hidden="true" />
            <span>Quick add</span>
          </Button>
        )}
      </div>

      {quickAddOpen && (
        <form
          onSubmit={handleQuickAddSubmit}
          className="mt-3 space-y-3 rounded-lg border border-border bg-muted/40 p-3"
        >
          {createError && <ErrorMessage message={createError} />}
          <div>
            <Label htmlFor="quick-customer-name">Name</Label>
            <Input
              id="quick-customer-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Customer name"
              className="mt-1"
              required
            />
          </div>
          <div>
            <Label htmlFor="quick-customer-phone">Phone</Label>
            <Input
              id="quick-customer-phone"
              type="tel"
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="0911..."
              className="mt-1"
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="quick-customer-email">Email (optional)</Label>
              <Input
                id="quick-customer-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="name@company.com"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="quick-customer-address">Address (optional)</Label>
              <Input
                id="quick-customer-address"
                value={newAddress}
                onChange={(e) => setNewAddress(e.target.value)}
                placeholder="Area or city"
                maxLength={200}
                className="mt-1"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="quick-customer-notes">Notes (optional)</Label>
            <Input
              id="quick-customer-notes"
              value={newNotes}
              onChange={(e) => setNewNotes(e.target.value)}
              placeholder="Delivery or payment preferences"
              maxLength={500}
              className="mt-1"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={creating} className="flex-1">
              {creating ? "Saving..." : "Save customer"}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setQuickAddOpen(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      <div className="relative mt-3">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer..."
          aria-label="Search customers"
          className="pl-9"
        />
      </div>

      <ul className="mt-3 max-h-48 divide-y divide-border overflow-y-auto rounded-lg border border-border">
        <li>
          <button
            type="button"
            onClick={() => onSelectCustomer(null)}
            className={cn(
              "flex min-h-11 w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              selectedCustomerId === null && "bg-secondary font-medium text-primary",
            )}
          >
            <span>Walk-in customer</span>
            {selectedCustomerId === null && (
              <Check className="size-4 shrink-0" aria-hidden="true" />
            )}
          </button>
        </li>

        {filteredCustomers.map((customer) => {
          const isSelected = selectedCustomerId === customer.id;
          return (
            <li key={customer.id}>
              <button
                type="button"
                onClick={() => onSelectCustomer(customer.id)}
                className={cn(
                  "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSelected && "bg-secondary font-medium text-primary",
                )}
              >
                <div className="min-w-0">
                  <p className="truncate">{customer.name}</p>
                  {customer.phone && (
                    <p className="text-xs text-muted-foreground">
                      {customer.phone}
                    </p>
                  )}
                </div>
                {isSelected && (
                  <Check className="size-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

