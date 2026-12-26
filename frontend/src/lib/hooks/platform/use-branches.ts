"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { fetchCurrentSession } from "@/components/auth/auth-api";
import { useLocations } from "@/lib/hooks/platform/use-settings";
import { queryKeys } from "@/lib/query-keys";
import { readStoredBranch, writeStoredBranch } from "@/lib/session-storage";
import type { Location } from "@/types/platform";

export type BranchMode = "single" | "multi";

export interface UseBranchesResult {
  branches: Location[];
  allLocations: Location[];
  mode: BranchMode;
  defaultBranchId: string | null;
  currentBranchId: string | null;
  currentBranch: Location | null;
  canChooseBranch: boolean;
  setCurrentBranch: (branchId: string | null) => void;
  isLoading: boolean;
}

const emptySubscribe = () => () => {};

export function useBranches(options?: { enabled?: boolean }): UseBranchesResult {
  const enabled = options?.enabled ?? true;
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const queryClient = useQueryClient();
  const locationsQuery = useLocations({ enabled });
  const sessionQuery = useQuery({
    queryKey: queryKeys.session,
    queryFn: () => fetchCurrentSession(),
    staleTime: 30_000,
    enabled,
  });

  const allLocations = useMemo(
    () =>
      [...(locationsQuery.data ?? [])].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    [locationsQuery.data],
  );

  const branches = useMemo(
    () => allLocations.filter((l) => l.isActive !== false),
    [allLocations],
  );

  const mode: BranchMode = mounted && branches.length >= 2 ? "multi" : "single";
  const defaultBranchId = mounted ? (branches[0]?.id ?? null) : null;

  const session = sessionQuery.data ?? null;
  const accountRole = session?.realRole ?? session?.role;
  const isOwnerAccount = accountRole === "BUSINESS_ADMIN";
  const isWorkingAsStaff =
    isOwnerAccount &&
    session?.role !== undefined &&
    session.role !== "BUSINESS_ADMIN";

  const canChooseBranch = mode === "multi" && isOwnerAccount;

  const currentBranchId = useMemo(() => {
    if (mode === "single") {
      if (isOwnerAccount && !isWorkingAsStaff) {
        return null;
      }
      return defaultBranchId;
    }

    const stored = readStoredBranch()?.locationId ?? null;
    if (isOwnerAccount) {
      const candidate = session?.locationId ?? stored;
      if (candidate && branches.some((b) => b.id === candidate)) {
        return candidate;
      }
      return isWorkingAsStaff ? defaultBranchId : null;
    }

    const assigned = session?.locationId ?? null;
    if (assigned && branches.some((b) => b.id === assigned)) {
      return assigned;
    }
    return defaultBranchId;
  }, [
    mode,
    isOwnerAccount,
    isWorkingAsStaff,
    session?.locationId,
    branches,
    defaultBranchId,
  ]);

  const currentBranch = useMemo(
    () =>
      currentBranchId
        ? (branches.find((b) => b.id === currentBranchId) ?? null)
        : null,
    [branches, currentBranchId],
  );

  const setCurrentBranch = useCallback(
    (branchId: string | null) => {
      writeStoredBranch(branchId ? { userKey: null, locationId: branchId } : null);
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.session }),
        queryClient.invalidateQueries({ queryKey: queryKeys.dashboard }),
        queryClient.invalidateQueries({ queryKey: queryKeys.orders }),
        queryClient.invalidateQueries({ queryKey: queryKeys.stock }),
        queryClient.invalidateQueries({ queryKey: queryKeys.reports }),
      ]);
    },
    [queryClient],
  );

  return {
    branches,
    allLocations,
    mode,
    defaultBranchId,
    currentBranchId,
    currentBranch,
    canChooseBranch,
    setCurrentBranch,
    isLoading: locationsQuery.isLoading,
  };
}
