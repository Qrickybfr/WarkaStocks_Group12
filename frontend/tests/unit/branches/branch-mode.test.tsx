import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useBranches } from "@/lib/hooks/platform/use-branches";
import { makeBranch } from "../../helpers/factories";
import { resetTempStore, seedActiveBusiness } from "../../helpers/temp-store";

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
  it("returns single mode when only one active location exists (ignoring deactivated ones)", async () => {
    const { business, session } = await seedActiveBusiness();
    const deactivated = {
      ...makeBranch({ id: "loc-off", name: "Closed Depot", isActive: false }),
      businessId: business.id,
    };
    const db = (await import("@/lib/temp-store/storage")).readTempDatabase();
    resetTempStore(
      {
        ...db,
        locations: [...db.locations, deactivated],
      },
      session,
    );

    const { result } = renderHook(() => useBranches(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.mode).toBe("single");
    expect(result.current.branches).toHaveLength(1);
    expect(result.current.defaultBranchId).toBe("loc-main");
  });

  it("returns multi mode when two or more active locations exist", async () => {
    await seedActiveBusiness({ extraBranchName: "Bole Depot" });

    const { result } = renderHook(() => useBranches(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.mode).toBe("multi");
    expect(result.current.branches).toHaveLength(2);
    expect(result.current.canChooseBranch).toBe(true);
  });
});

