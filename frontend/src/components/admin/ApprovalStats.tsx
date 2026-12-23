import { CheckCircle2, Flag, Hourglass, TrendingUp } from "lucide-react";

export function ApprovalStats({
  pendingCount,
  approvedCount,
  flaggedCount,
}: {
  pendingCount: number;
  approvedCount: number;
  flaggedCount: number;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <div className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
              Pending Applications
            </p>
            <div className="mt-2.5 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold tracking-tight text-[#101828]">
                {pendingCount}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning">
                <TrendingUp className="size-3" />
                <span>In queue</span>
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#667085]">
              Awaiting compliance review
            </p>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary">
            <Hourglass className="size-4" />
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
              Approved Today
            </p>
            <div className="mt-2.5 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold tracking-tight text-[#101828]">
                {approvedCount}
              </span>
              <span className="inline-flex items-center rounded bg-success-soft px-1.5 py-0.5 text-[11px] font-semibold text-success">
                Verified
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#667085]">
              Direct registry sync active
            </p>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
            <CheckCircle2 className="size-4" />
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
              Flagged / Incomplete
            </p>
            <div className="mt-2.5 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold tracking-tight text-[#101828]">
                {flaggedCount}
              </span>
              <span className="text-[11px] font-semibold text-danger">
                Needs check
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#667085]">
              Missing optional license or flagged
            </p>
          </div>
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger">
            <Flag className="size-4" />
          </span>
        </div>
      </div>
    </div>
  );
}
