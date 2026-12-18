import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function StaffSkeleton() {
  return (
    <div
      className="space-y-5 animate-pulse"
      aria-busy="true"
      aria-label="Loading staff members"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 rounded-2xl border border-[#eaecf0] bg-card p-5"
          >
            <div className="flex justify-between">
              <div className="h-3 w-24 rounded bg-muted" />
              <div className="size-8 rounded-lg bg-muted" />
            </div>
            <div className="mt-4 h-7 w-16 rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[#eaecf0] bg-card p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-5 w-44 rounded bg-muted" />
            <div className="h-3.5 w-64 rounded bg-muted" />
          </div>
          <div className="h-10 w-36 rounded-lg bg-muted" />
        </div>
        <div className="mt-6 space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-14 w-full rounded-xl bg-muted/60" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function StaffErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-2xl border border-danger/25 bg-card px-6 py-14 text-center shadow-xs"
    >
      <div className="flex size-12 items-center justify-center rounded-full bg-danger-soft text-danger">
        <AlertCircle className="size-6" />
      </div>
      <h2 className="mt-4 text-base font-semibold text-[#101828]">
        Unable to load team members
      </h2>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#667085]">
        {message}
      </p>
      <Button type="button" onClick={onRetry} className="mt-5 gap-2">
        <RefreshCw className="size-4" />
        <span>Retry</span>
      </Button>
    </div>
  );
}
