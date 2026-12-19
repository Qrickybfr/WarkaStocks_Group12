"use client";

import { Check, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Supplier } from "@/types/commerce";

export interface SupplierSelectProps {
  suppliers: Supplier[];
  value: string | null;
  onChange: (id: string | null) => void;
  disabled?: boolean;
  placeholder?: string;
  error?: string;
}

export function SupplierSelect({
  suppliers,
  value,
  onChange,
  disabled = false,
  placeholder = "Select supplier",
  error,
}: SupplierSelectProps) {
  const [search, setSearch] = useState("");
  const isSearchable = suppliers.length > 8;

  const filteredSuppliers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return suppliers;
    return suppliers.filter(
      (supplier) =>
        supplier.name.toLowerCase().includes(query) ||
        (supplier.phone ?? "").toLowerCase().includes(query),
    );
  }, [suppliers, search]);

  if (!isSearchable) {
    return (
      <div>
        <select
          value={value ?? ""}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value ? e.target.value : null)}
          aria-invalid={!!error}
          aria-label={placeholder}
          className={cn(
            "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
            error && "border-destructive",
          )}
        >
          <option value="">{placeholder}</option>
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.name}
            </option>
          ))}
        </select>
        {error && (
          <p className="mt-1 text-xs text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          value={search}
          disabled={disabled}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          aria-invalid={!!error}
          className="pl-9"
        />
      </div>

      <ul
        className={cn(
          "max-h-48 divide-y divide-border overflow-y-auto rounded-lg border bg-card",
          error ? "border-destructive" : "border-border",
        )}
      >
        {filteredSuppliers.length === 0 ? (
          <li className="px-3 py-3 text-center text-xs text-muted-foreground">
            No suppliers found
          </li>
        ) : (
          filteredSuppliers.map((supplier) => {
            const selected = value === supplier.id;
            return (
              <li key={supplier.id}>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(selected ? null : supplier.id)}
                  className={cn(
                    "flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                    selected && "bg-secondary font-medium text-primary",
                  )}
                >
                  <span className="truncate">{supplier.name}</span>
                  {selected && (
                    <Check className="size-4 shrink-0" aria-hidden="true" />
                  )}
                </button>
              </li>
            );
          })
        )}
      </ul>

      {error && (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

