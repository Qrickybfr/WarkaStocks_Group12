"use client";

import { Pencil, Phone, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  CustomerFormDialog,
  type CustomerFormSubmitInput,
} from "@/components/customers/CustomerFormDialog";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Pagination } from "@/components/tables/Pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getErrorMessage } from "@/lib/errors";
import { formatQuantity } from "@/lib/formatters";
import type { Customer } from "@/types/commerce";

export interface CustomersViewProps {
  customers?: Customer[];
  readOnly?: boolean;
  isLoading?: boolean;
  loadError?: unknown;
  saving?: boolean;
  page?: number;
  pageSize?: number;
  totalCount?: number;
  onRetry?: () => void;
  onPageChange?: (page: number) => void;
  onSearch?: (text: string) => void;
  onCreateCustomer?: (input: CustomerFormSubmitInput) => Promise<void> | void;
  onUpdateCustomer?: (
    id: string,
    input: CustomerFormSubmitInput,
  ) => Promise<void> | void;
}

export function CustomersView({
  customers = [],
  readOnly = false,
  isLoading = false,
  loadError = null,
  saving = false,
  page = 1,
  pageSize = 20,
  totalCount,
  onRetry,
  onPageChange,
  onSearch,
  onCreateCustomer,
  onUpdateCustomer,
}: CustomersViewProps) {
  const [searchText, setSearchText] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchText.trim();
      setDebouncedQuery(trimmed);
      onSearch?.(trimmed);
    }, 200);

    return () => clearTimeout(timer);
  }, [searchText, onSearch]);

  const filteredCustomers = useMemo(() => {
    if (!debouncedQuery) return customers;
    const lower = debouncedQuery.toLowerCase();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(lower) ||
        (c.phone ?? "").toLowerCase().includes(lower),
    );
  }, [customers, debouncedQuery]);

  const effectiveTotal = totalCount ?? filteredCustomers.length;
  const totalPages = Math.max(
    1,
    Math.ceil(effectiveTotal / Math.max(1, pageSize)),
  );

  const columns: Column<Customer>[] = [
    {
      key: "name",
      header: "Name",
      render: (row) => (
        <Link
          href={`/customers/${row.id}`}
          className="font-semibold text-primary hover:underline"
        >
          {row.name}
        </Link>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      render: (row) => (
        <span className="text-muted-foreground">{row.phone || "-"}</span>
      ),
    },
    {
      key: "email",
      header: "Email",
      render: (row) => (
        <span className="text-muted-foreground">{row.email || "-"}</span>
      ),
    },
    {
      key: "address",
      header: "Address",
      render: (row) => (
        <span className="text-muted-foreground">{row.address || "-"}</span>
      ),
    },
    ...(readOnly
      ? []
      : [
          {
            key: "id" as const,
            header: "Actions",
            render: (row: Customer) => (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditingCustomer(row)}
                aria-label={`Edit ${row.name}`}
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                <span>Edit</span>
              </Button>
            ),
          },
        ]),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-sm">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search by name or phone..."
              aria-label="Search customers by name or phone"
              className="pl-9"
            />
          </div>

          {searchText && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSearchText("");
                setDebouncedQuery("");
                onSearch?.("");
              }}
            >
              <X className="size-4" aria-hidden="true" />
              <span>Clear</span>
            </Button>
          )}
        </div>

        {!readOnly && (
          <Button type="button" onClick={() => setAddOpen(true)}>
            <Plus className="size-4" aria-hidden="true" />
            <span>Add customer</span>
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="space-y-3" role="status" aria-label="Loading customers">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-16 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      ) : loadError ? (
        <ErrorState
          description={
            typeof loadError === "string"
              ? loadError
              : getErrorMessage(loadError)
          }
          onRetry={onRetry}
        />
      ) : filteredCustomers.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <EmptyState
            title={
              debouncedQuery
                ? "No customers match your search"
                : "No customers yet"
            }
            description={
              debouncedQuery
                ? "Try a different name or phone number."
                : "Add your first customer to keep track of their orders."
            }
            action={
              debouncedQuery ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setSearchText("");
                    setDebouncedQuery("");
                    onSearch?.("");
                  }}
                >
                  Clear
                </Button>
              ) : !readOnly ? (
                <Button type="button" onClick={() => setAddOpen(true)}>
                  <Plus className="size-4" aria-hidden="true" />
                  <span>Add customer</span>
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              data={filteredCustomers}
              getRowId={(row) => row.id}
            />
          </div>

          <ul className="space-y-3 md:hidden">
            {filteredCustomers.map((customer) => (
              <li
                key={customer.id}
                className="min-h-11 rounded-xl border border-border bg-card p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/customers/${customer.id}`}
                    className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
                  >
                    {customer.name}
                  </Link>

                  {!readOnly && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingCustomer(customer)}
                      aria-label={`Edit ${customer.name}`}
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </Button>
                  )}
                </div>

                <div className="mt-1 space-y-1 text-xs text-muted-foreground">
                  {customer.phone && (
                    <a
                      href={`tel:${customer.phone}`}
                      className="inline-flex min-h-11 items-center gap-1.5 font-medium text-foreground hover:text-primary hover:underline"
                    >
                      <Phone className="size-3.5" aria-hidden="true" />
                      <span>{customer.phone}</span>
                    </a>
                  )}
                  {customer.email && <p>{customer.email}</p>}
                  {customer.address && <p>{customer.address}</p>}
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Showing {formatQuantity(filteredCustomers.length)} of{" "}
              {formatQuantity(effectiveTotal)}
            </p>
            {onPageChange && (
              <Pagination
                page={page}
                totalPages={totalPages}
                onPageChange={onPageChange}
              />
            )}
          </div>
        </>
      )}

      <CustomerFormDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        saving={saving}
        onSubmit={async (input) => {
          await onCreateCustomer?.(input);
        }}
      />

      <CustomerFormDialog
        open={editingCustomer !== null}
        onClose={() => setEditingCustomer(null)}
        customer={editingCustomer ?? undefined}
        saving={saving}
        onSubmit={async (input) => {
          if (!editingCustomer) return;
          await onUpdateCustomer?.(editingCustomer.id, input);
        }}
      />
    </div>
  );
}

