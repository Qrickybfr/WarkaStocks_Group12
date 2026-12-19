
import type { Location } from "@/types/platform";

type StockFiltersProps = {
  locations: Location[];
  selectedLocation: string;
  onLocationChange: (value: string) => void;
  lowStockOnly: boolean;
  onLowStockChange: (value: boolean) => void;
};

export function StockFilters({
  locations,
  selectedLocation,
  onLocationChange,
  lowStockOnly,
  onLowStockChange,
}: StockFiltersProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <select
        value={selectedLocation}
        onChange={(event) => onLocationChange(event.target.value)}
        className="h-10 rounded-md border bg-background px-3 text-sm"
        aria-label="Filter by location"
      >
        <option value="all">All locations</option>
        {locations.map((location) => (
          <option key={location.id} value={location.id}>
            {location.name}
          </option>
        ))}
      </select>

      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={lowStockOnly}
          onChange={(event) => onLowStockChange(event.target.checked)}
          className="h-4 w-4 rounded border"
        />
        Show low-stock products only
      </label>
    </div>
  );
}
