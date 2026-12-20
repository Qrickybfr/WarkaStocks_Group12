"use client";

import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { getErrorMessage } from "@/lib/errors";
import { formatQuantity } from "@/lib/formatters";
import type { Supplier } from "@/types/commerce";

export interface SuppliersPanelProps {
  suppliers?: Supplier[];
  isLoading?: boolean;
  loadError?: unknown;
  saving?: boolean;
  onRetry?: () => void;
  onCreateSupplier?: (input: {
    name: string;
    phone?: string;
    leadTimeDays: number;
  }) => Promise<void> | void;
}

export function SuppliersPanel({
  suppliers = [],
  isLoading = false,
  loadError = null,
  onRetry,
}: SuppliersPanelProps) {
  const columns: Column<Supplier>[] = [
    {
      key: "name",
      header: "Name",
      render: (row) => <span className="font-medium">{row.name}</span>,
    },
    {
      key: "phone",
      header: "Phone",
      render: (row) => (
        <span className="text-muted-foreground">{row.phone || "-"}</span>
      ),
    },
    {
      key: "leadTimeDays",
      header: "Lead time",
      render: (row) => (
        <span>{formatQuantity(row.leadTimeDays)} days</span>
      ),
    },
  ];

  if (isLoading) {
    return <LoadingState message="Loading suppliers..." />;
  }

  if (loadError) {
    return (
      <ErrorState
        description={
          typeof loadError === "string"
            ? loadError
            : getErrorMessage(loadError)
        }
        onRetry={onRetry}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {formatQuantity(suppliers.length)} supplier
          {suppliers.length === 1 ? "" : "s"} &middot; Suppliers are added
          when creating a purchase order.
        </p>
      </div>

      {suppliers.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <EmptyState
            title="No suppliers yet"
            description="Suppliers are added automatically when you enter a supplier name on a new purchase order."
          />
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              data={suppliers}
              getRowId={(row) => row.id}
            />
          </div>

          <ul className="space-y-3 md:hidden">
            {suppliers.map((supplier) => (
              <li
                key={supplier.id}
                className="min-h-11 rounded-xl border border-border bg-card p-4 shadow-xs"
              >
                <p className="text-sm font-semibold text-foreground">
                  {supplier.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{supplier.phone || "No phone"}</span>
                  <span>{formatQuantity(supplier.leadTimeDays)} days lead</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
