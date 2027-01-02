"use client";

import { ArrowLeft, Search } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { DataTable, type Column } from "@/components/tables/DataTable";
import { Pagination } from "@/components/tables/Pagination";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { BackendStockMovementDTO } from "@/lib/api/mappers/inventory";
import { getErrorMessage } from "@/lib/errors";
import { formatDateTime, formatQuantity } from "@/lib/formatters";
import {
  MOVEMENTS_PAGE_SIZE,
  useStockMovements,
  type StockMovementFilters,
} from "@/lib/hooks/inventory/use-stock-movements";
import { useBranches } from "@/lib/hooks/platform/use-branches";

const TYPE_LABEL: Record<string, string> = {
  RECEIPT: "Delivery received",
  OPENING_IMPORT: "Added by import or opening stock",
  SALE: "Sale",
  SALE_CANCEL: "Cancelled sale",
  TRANSFER_OUT: "Transfer out",
  TRANSFER_IN: "Transfer in",
  ADJUSTMENT: "Stock count",
  DAMAGE: "Damaged",
};

const COLUMNS: Column<BackendStockMovementDTO>[] = [
  {
    key: "createdAt",
    header: "Date",
    render: (row) => (
      <span className="whitespace-nowrap">{formatDateTime(row.createdAt)}</span>
    ),
  },
  {
    key: "productName",
    header: "Product",
    render: (row) => (
      <div>
        <p className="font-medium text-foreground">{row.productName}</p>
        <p className="text-xs text-muted-foreground">{row.productSku}</p>
      </div>
    ),
  },
  { key: "locationName", header: "Branch" },
  {
    key: "type",
    header: "What happened",
    render: (row) => TYPE_LABEL[row.type] ?? row.type,
  },
  {
    key: "quantity",
    header: "Quantity",
    render: (row) => (
      <span
        className={
          row.quantity < 0
            ? "font-semibold tabular-nums text-danger"
            : "font-semibold tabular-nums text-success"
        }
      >
        {row.quantity > 0 ? "+" : ""}
        {formatQuantity(row.quantity)}
      </span>
    ),
  },
  {
    key: "note",
    header: "Reason",
    // The server writes "PO PO-000001" for deliveries.
    render: (row) => row.note?.replace(/^PO (?=PO-)/, "Order ") || "-",
  },
  {
    key: "userName",
    header: "Done by",
    render: (row) => (
      <span className="font-medium text-foreground">{row.userName ?? "-"}</span>
    ),
  },
];

const NO_FILTERS: StockMovementFilters = {
  search: "",
  locationId: "",
  type: "",
  from: "",
  to: "",
  page: 1,
};

/** Every change to stock, with the reason and the person responsible. */
export function StockMovementsPage() {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [searchText, setSearchText] = useState("");
  const { allLocations } = useBranches();
  const { data, error, isLoading, isPlaceholderData, refetch } =
    useStockMovements(filters);

  useEffect(() => {
    const search = searchText.trim();
    const timer = setTimeout(
      () =>
        setFilters((prev) =>
          prev.search === search ? prev : { ...prev, search, page: 1 },
        ),
      300,
    );
    return () => clearTimeout(timer);
  }, [searchText]);

  const change = (patch: Partial<StockMovementFilters>) =>
    setFilters((prev) => ({ ...prev, page: 1, ...patch }));

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/stock"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to Stock
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Stock movements</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every change to stock, why it happened and who did it.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="sm:col-span-2 lg:col-span-1">
          <Label htmlFor="movement-search">Search</Label>
          <div className="relative mt-1.5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="movement-search"
              value={searchText}
              maxLength={100}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Product or person"
              className="bg-card pl-10"
            />
          </div>
        </div>
        {allLocations.length > 1 && (
          <div>
            <Label htmlFor="movement-branch">Branch</Label>
            <Select
              id="movement-branch"
              value={filters.locationId}
              onValueChange={(locationId) => change({ locationId })}
              className="mt-1.5 bg-card"
            >
              <option value="">All branches</option>
              {allLocations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <Label htmlFor="movement-type">What happened</Label>
          <Select
            id="movement-type"
            value={filters.type}
            onValueChange={(type) => change({ type })}
            className="mt-1.5 bg-card"
          >
            <option value="">Everything</option>
            {Object.entries(TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="movement-from">From</Label>
          <DatePicker
            id="movement-from"
            value={filters.from}
            onChange={(from) => change({ from })}
            placeholder="First day"
            className="mt-1.5"
          />
        </div>
        <div>
          <Label htmlFor="movement-to">To</Label>
          <DatePicker
            id="movement-to"
            value={filters.to}
            onChange={(to) => change({ to })}
            placeholder="Last day"
            className="mt-1.5"
          />
        </div>
      </div>

      {error ? (
        <ErrorState
          description={getErrorMessage(error)}
          onRetry={() => void refetch()}
        />
      ) : isLoading || !data ? (
        <LoadingState message="Loading stock movements..." />
      ) : (
        <div
          className={isPlaceholderData ? "opacity-60" : undefined}
          aria-busy={isPlaceholderData}
        >
          <DataTable
            columns={COLUMNS}
            data={data.items}
            getRowId={(row) => row.id}
            emptyMessage="No stock movements found."
          />
          <Pagination
            page={filters.page}
            totalPages={Math.ceil(data.total / MOVEMENTS_PAGE_SIZE)}
            onPageChange={(page) => change({ page })}
          />
        </div>
      )}
    </div>
  );
}
