"use client";

import { useState } from "react";
import { ExecutiveDashboard } from "@/components/dashboard/ExecutiveDashboard";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { getErrorMessage } from "@/lib/errors";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { useOwnerDashboard } from "@/lib/hooks/platform/use-dashboard";
import type { Role } from "@/types/platform";

export function ExecutiveDashboardContainer({ role }: { role: Role }) {
  const { branches, mode } = useBranches();
  const [branchFilter, setBranchFilter] = useState<string | null>(null);
  const effectiveBranch = mode === "multi" ? branchFilter : null;
  const query = useOwnerDashboard(effectiveBranch);

  if (query.isLoading) {
    return <LoadingState />;
  }

  if (query.isError) {
    return (
      <ErrorState
        description={getErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <ExecutiveDashboard
      role={role}
      data={query.data}
      branches={branches}
      isMultiBranch={mode === "multi"}
      branchFilter={effectiveBranch}
      onBranchFilterChange={setBranchFilter}
    />
  );
}
