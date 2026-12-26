"use client";

import { useState } from "react";
import { ExecutiveDashboard } from "@/components/dashboard/ExecutiveDashboard";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { getErrorMessage } from "@/lib/errors";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { useOwnerDashboard } from "@/lib/hooks/platform/use-dashboard";
import type { Role } from "@/types/platform";

export function ExecutiveDashboardContainer({
  role,
  realRole,
}: {
  role: Role;
  realRole?: Role;
}) {
  const { branches, mode, defaultBranchId } = useBranches();
  const [branchFilter, setBranchFilter] = useState<string | null>(null);
  const effectiveBranch = mode === "multi" ? branchFilter : null;
  const query = useOwnerDashboard({ locationId: effectiveBranch });

  if (query.isLoading) {
    return <LoadingState />;
  }

  if (query.isError) {
    const message =
      query.error instanceof Error && query.error.message
        ? query.error.message
        : getErrorMessage(query.error);
    return (
      <ErrorState
        description={message}
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <ExecutiveDashboard
      role={role}
      realRole={realRole}
      data={query.data}
      branches={branches}
      isMultiBranch={mode === "multi"}
      defaultBranchId={defaultBranchId}
      branchFilter={effectiveBranch}
      onBranchFilterChange={setBranchFilter}
    />
  );
}
