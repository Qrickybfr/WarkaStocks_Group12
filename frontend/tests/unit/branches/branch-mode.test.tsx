import { renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

describe("useBranches mode rules", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns single mode when only one active location exists (ignoring deactivated ones)", async () => {
    const state = createFakeApiState();
    state.locations.push({
      id: "loc-off",
      name: "Closed Depot",
      type: "DEPOT",
      address: null,
      phone: null,
      isActive: false,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    installFakeApi(state);

    const { result } = renderHook(() => useBranches(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.mode).toBe("single");
    expect(result.current.branches).toHaveLength(1);
    expect(result.current.defaultBranchId).toBe("loc-main");
  });

  it("returns multi mode when two or more active locations exist", async () => {
    const state = createFakeApiState();
    state.locations.push({
      id: "loc-bole",
      name: "Bole Depot",
      type: "DEPOT",
      address: null,
      phone: null,
      isActive: true,
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    installFakeApi(state);

    const { result } = renderHook(() => useBranches(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.mode).toBe("multi");
    expect(result.current.branches).toHaveLength(2);
    expect(result.current.canChooseBranch).toBe(true);
  });
});
