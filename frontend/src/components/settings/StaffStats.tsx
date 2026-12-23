import { CheckCircle2, UserPlus, Users } from "lucide-react";
import { WORKSPACE_SEAT_LIMIT } from "@/components/settings/staff-data";

export function StaffStats({
  totalCount,
  activeCount,
}: {
  totalCount: number;
  activeCount: number;
}) {
  const seatsLeft = Math.max(0, WORKSPACE_SEAT_LIMIT - totalCount);
  const capacityPercent = Math.min(
    100,
    Math.round((totalCount / WORKSPACE_SEAT_LIMIT) * 100),
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
            Total Staff
          </span>
          <span className="flex size-7 items-center justify-center rounded-md bg-[#f2f4f7] text-[#667085]">
            <Users className="size-3.5" />
          </span>
        </div>
        <div className="mt-2.5 flex items-baseline gap-2">
          <span className="text-2xl font-bold tracking-tight text-[#101828]">
            {totalCount}
          </span>
          <span className="text-xs text-[#667085]">Registered</span>
        </div>
      </div>

      <div className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
            Active Now
          </span>
          <span className="flex size-7 items-center justify-center rounded-md bg-success-soft text-success">
            <CheckCircle2 className="size-3.5" />
          </span>
        </div>
        <div className="mt-2.5 flex items-baseline gap-2">
          <span className="text-2xl font-bold tracking-tight text-[#101828]">
            {activeCount}
          </span>
          <span className="text-xs text-[#667085]">Verified</span>
        </div>
      </div>

      <div className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
            Seats Left
          </span>
          <span className="flex size-7 items-center justify-center rounded-md bg-[#f2f4f7] text-[#667085]">
            <UserPlus className="size-3.5" />
          </span>
        </div>
        <div className="mt-2.5 flex items-baseline gap-2">
          <span className="text-2xl font-bold tracking-tight text-[#101828]">
            {seatsLeft}
          </span>
          <span className="text-xs text-[#667085]">
            Of {WORKSPACE_SEAT_LIMIT} Seats
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-[#eaecf0] bg-card p-5 shadow-2xs">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
              Workspace Capacity
            </span>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-[#101828]">
                {capacityPercent}%
              </span>
              <span className="text-xs text-[#667085]">Capacity used</span>
            </div>
          </div>

          <div
            className="flex size-10 shrink-0 items-center justify-center rounded-full"
            style={{
              background: `conic-gradient(#0b5d3f ${capacityPercent * 3.6}deg, #e4e7ec 0deg)`,
            }}
            aria-hidden="true"
          >
            <div className="size-7 rounded-full bg-card" />
          </div>
        </div>
      </div>
    </div>
  );
}
