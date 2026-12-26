import { beforeEach, describe, expect, it } from "vitest";
import { loadResetRequests } from "@/lib/mock-auth-store";

describe("mock-auth-store loadResetRequests", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("returns a stable cached reference when localStorage is empty", () => {
    const first = loadResetRequests();
    const second = loadResetRequests();
    expect(first).toEqual([]);
    expect(second).toBe(first);
  });
});
