import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { step: 1, shortLabel: "Owner Info", stepLabel: "STEP 1" },
  { step: 2, shortLabel: "Business & License", stepLabel: "STEP 2" },
  { step: 3, shortLabel: "Review & Submit", stepLabel: "STEP 3" },
] as const;

export function BusinessRegistrationStepper({
  currentStep,
  variant = "minimal",
}: {
  currentStep: 1 | 2 | 3;
  variant?: "minimal" | "bar" | "compact";
}) {
  if (variant === "compact") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {STEPS.map((item, idx) => {
            const done = item.step < currentStep;
            const active = item.step === currentStep;
            return (
              <div key={item.step} className="flex items-center gap-2">
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-xs font-semibold",
                    done && "bg-primary/15 text-primary",
                    active && "bg-primary text-primary-foreground",
                    !done && !active && "bg-[#eaecf0] text-[#667085]",
                  )}
                >
                  {done ? <Check className="size-3.5 stroke-[2.5]" /> : item.step}
                </span>
                {active && (
                  <span className="text-xs font-semibold text-[#1d2939]">
                    Step {item.step}: {item.shortLabel}
                  </span>
                )}
                {idx < STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="h-px w-4 bg-[#d0d5dd] sm:w-6"
                  />
                )}
              </div>
            );
          })}
        </div>
        <span className="text-xs font-medium text-[#667085]">
          {currentStep}/3 ({Math.round((currentStep / 3) * 100)}%)
        </span>
      </div>
    );
  }

  if (variant === "bar") {
    return (
      <div className="rounded-xl border border-[#eaecf0] bg-card px-4 py-3.5 shadow-xs sm:px-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {STEPS.map((item) => {
            const done = item.step < currentStep;
            const active = item.step === currentStep;
            return (
              <div key={item.step} className="flex items-center gap-3">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                    done && "bg-primary text-primary-foreground",
                    active &&
                      "bg-primary text-primary-foreground ring-4 ring-primary/15",
                    !done &&
                      !active &&
                      "border border-[#d0d5dd] bg-[#f8f9fc] text-[#667085]",
                  )}
                >
                  {done ? <Check className="size-3.5 stroke-[2.5]" /> : item.step}
                </span>
                <div className="min-w-0 leading-tight">
                  <p
                    className={cn(
                      "text-[10px] font-semibold uppercase tracking-wider",
                      active || done ? "text-primary" : "text-[#98a2b3]",
                    )}
                  >
                    {active ? `${item.stepLabel} OF 3` : item.stepLabel}
                  </p>
                  <p
                    className={cn(
                      "truncate text-xs font-semibold",
                      active || done ? "text-[#101828]" : "text-[#667085]",
                    )}
                  >
                    {item.shortLabel}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[520px]">
      <div className="flex items-start justify-between">
        {STEPS.map((item, idx) => {
          const done = item.step < currentStep;
          const active = item.step === currentStep;
          return (
            <div key={item.step} className="flex flex-1 items-start">
              <div className="flex flex-col items-center text-center">
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                    done && "bg-primary text-primary-foreground",
                    active &&
                      "bg-primary text-primary-foreground ring-4 ring-primary/15",
                    !done &&
                      !active &&
                      "border border-[#d0d5dd] bg-card text-[#667085]",
                  )}
                >
                  {done ? <Check className="size-4 stroke-[2.5]" /> : item.step}
                </span>
                <span
                  className={cn(
                    "mt-2 text-[11px] font-medium whitespace-nowrap",
                    active || done
                      ? "font-semibold text-primary"
                      : "text-[#98a2b3]",
                  )}
                >
                  {item.shortLabel}
                </span>
              </div>
              {idx < STEPS.length - 1 && (
                <div className="mx-2 mt-4 h-px flex-1 bg-[#e4e7ec]" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
