import { AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AdminDashboardSkeleton() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-48 rounded-lg bg-muted" />
          <div className="h-4 w-72 rounded-md bg-muted" />
        </div>
        <div className="flex gap-2">
          <div className="h-10 w-36 rounded-lg bg-muted" />
          <div className="h-10 w-44 rounded-lg bg-muted" />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-32 rounded-2xl border border-[#eaecf0] bg-card p-5"
          >
            <div className="flex justify-between">
              <div className="h-3.5 w-28 rounded bg-muted" />
              <div className="size-8 rounded-lg bg-muted" />
            </div>
            <div className="mt-4 h-7 w-20 rounded bg-muted" />
            <div className="mt-3 h-3 w-32 rounded bg-muted" />
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.55fr_1fr]">
        <div className="h-[340px] rounded-2xl border border-[#eaecf0] bg-card p-6" />
        <div className="h-[340px] rounded-2xl border border-[#eaecf0] bg-card p-6" />
      </div>

      <div className="h-64 rounded-2xl border border-[#eaecf0] bg-card p-6" />
    </div>
  );
}

export function AdminDashboardError({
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
        Unable to load platform overview
      </h2>
      <p className="mt-1 max-w-md text-xs leading-relaxed text-[#667085]">
        {message}
      </p>
      <Button type="button" onClick={onRetry} className="mt-5 gap-2">
        <RefreshCw className="size-4" />
        <span>Retry loading</span>
      </Button>
    </div>
  );
}
