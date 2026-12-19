import { ArrowLeft, Clock, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { WarkaBoxMark } from "@/components/auth/AuthIcons";
import { Button } from "@/components/ui/button";
import type { BusinessRegistrationData } from "@/types/platform";

export function RegistrationSubmittedCard({
  data,
  referenceId,
  onStartNew,
}: {
  data: BusinessRegistrationData;
  referenceId: string;
  onStartNew: () => void;
}) {
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <div className="flex flex-col items-center text-center">
        <WarkaBoxMark />
        <h1 className="mt-3 font-serif text-[26px] font-bold tracking-tight text-[#0d3b29]">
          Warka Inventory
        </h1>
      </div>

      <div className="mt-6 rounded-2xl border border-[#eaecf0] bg-card p-6 text-center shadow-[0_8px_30px_rgba(16,35,26,0.06)] sm:p-8">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-warning-soft text-warning">
          <Clock className="size-7" />
        </div>

        <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-warning">
          Waiting for Approval
        </span>

        <h2 className="mt-3 font-serif text-2xl font-bold text-[#0d3b29]">
          Your business is waiting for approval
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#667085]">
          Thank you, <strong>{data.firstName} {data.lastName}</strong>. Your
          registration for <strong>{data.legalCompanyName}</strong> has been
          submitted to the platform administrator queue. You will be able to
          sign in once your business status changes from{" "}
          <span className="font-semibold text-[#101828]">Pending</span> to{" "}
          <span className="font-semibold text-primary">Active</span>.
        </p>

        <dl className="mt-6 grid gap-3 rounded-xl border border-[#eaecf0] bg-[#f8f9fc] p-4 text-left text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
              Application Reference
            </dt>
            <dd className="mt-1 font-mono font-semibold text-[#101828]">
              {referenceId}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#98a2b3]">
              Primary Contact Email
            </dt>
            <dd className="mt-1 truncate font-medium text-[#101828]">
              {data.workEmail}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-primary/15 bg-secondary/50 p-3.5 text-left text-xs text-secondary-foreground">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>
            No backend submission was sent in this frontend preview. Super Admin
            approval workflows will connect to this application queue later.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/login"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            <ArrowLeft className="size-4" />
            <span>Back to sign in</span>
          </Link>
          <Button type="button" variant="outline" onClick={onStartNew}>
            Register another business
          </Button>
        </div>
      </div>
    </div>
  );
}
