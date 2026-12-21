"use client";

import { useState } from "react";
import type { BusinessReportDays } from "@/components/reports/buildBusinessReport";
import { BusinessReportView } from "@/components/reports/BusinessReportView";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { useBusinessReport } from "@/lib/hooks/platform/use-reports";

export function BusinessReportContainer() {
  const [days, setDays] = useState<BusinessReportDays>(30);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);

  const { branches, mode, isLoading: branchesLoading } = useBranches();
  const isMultiBranch = mode === "multi";
  const effectiveBranchId = isMultiBranch ? selectedBranchId : null;

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useBusinessReport({
    days,
    locationId: effectiveBranchId,
  });

  return (
    <BusinessReportView
      data={data ?? null}
      days={days}
      onDaysChange={setDays}
      branches={branches}
      isMultiBranch={isMultiBranch}
      selectedBranchId={effectiveBranchId}
      onBranchChange={setSelectedBranchId}
      isLoading={isLoading || branchesLoading}
      loadError={error}
      onRetry={() => {
        void refetch();
      }}
    />
  );
}

