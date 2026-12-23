import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildStockSeries } from "@/components/stock/buildStockSeries";
import type { StockMovement } from "@/types/inventory";

describe("buildStockSeries", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 2026-12-20 12:00 UTC => 2026-12-20 15:00 Africa/Addis_Ababa
    vi.setSystemTime(new Date("2026-12-20T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns an empty array when there are no movements", () => {
    expect(buildStockSeries([], 30, "all")).toEqual([]);
  });

  it("renders a single-day point when the first movement is today", () => {
    const movements: StockMovement[] = [
      {
        id: "m-1",
        productId: "p-1",
        locationId: "loc-1",
        type: "OPENING_IMPORT",
        quantity: 25,
        createdAt: "2026-12-20T09:00:00.000Z",
      },
    ];

    const series = buildStockSeries(movements, 30, "all");
    expect(series).toHaveLength(1);
    expect(series[0]).toMatchObject({
      date: "2026-12-20",
      total: 25,
      change: 25,
    });
  });

  it("carries forward totals on days without movements and starts at pre-range balance", () => {
    const movements: StockMovement[] = [
      // Before 7-day window (window is Dec 14..Dec 20)
      {
        id: "m-0",
        productId: "p-1",
        locationId: "loc-1",
        type: "OPENING_IMPORT",
        quantity: 100,
        createdAt: "2026-12-01T10:00:00.000Z",
      },
      // Sale on Dec 16
      {
        id: "m-1",
        productId: "p-1",
        locationId: "loc-1",
        type: "SALE",
        quantity: -15,
        createdAt: "2026-12-16T10:00:00.000Z",
      },
      // Purchase receipt on Dec 18
      {
        id: "m-2",
        productId: "p-1",
        locationId: "loc-1",
        type: "PURCHASE_RECEIPT",
        quantity: 40,
        createdAt: "2026-12-18T10:00:00.000Z",
      },
    ];

    const series = buildStockSeries(movements, 7, "all");
    expect(series).toHaveLength(7);
    expect(series[0]).toMatchObject({ date: "2026-12-14", total: 100, change: 0 });
    expect(series[1]).toMatchObject({ date: "2026-12-15", total: 100, change: 0 });
    expect(series[2]).toMatchObject({ date: "2026-12-16", total: 85, change: -15 });
    expect(series[3]).toMatchObject({ date: "2026-12-17", total: 85, change: 0 });
    expect(series[4]).toMatchObject({ date: "2026-12-18", total: 125, change: 40 });
    expect(series[6]).toMatchObject({ date: "2026-12-20", total: 125, change: 0 });
  });

  it("nets transfers to zero in All branches and tracks branch-level changes when filtered", () => {
    const movements: StockMovement[] = [
      {
        id: "m-1",
        productId: "p-1",
        locationId: "loc-1",
        type: "OPENING_IMPORT",
        quantity: 50,
        createdAt: "2026-12-18T10:00:00.000Z",
      },
      {
        id: "m-2",
        productId: "p-1",
        locationId: "loc-1",
        type: "TRANSFER_OUT",
        quantity: -20,
        createdAt: "2026-12-19T10:00:00.000Z",
      },
      {
        id: "m-3",
        productId: "p-1",
        locationId: "loc-2",
        type: "TRANSFER_IN",
        quantity: 20,
        createdAt: "2026-12-19T10:00:00.000Z",
      },
    ];

    const allBranches = buildStockSeries(movements, 30, "all");
    expect(allBranches.map((p) => ({ date: p.date, total: p.total, change: p.change }))).toEqual([
      { date: "2026-12-18", total: 50, change: 50 },
      { date: "2026-12-19", total: 50, change: 0 },
      { date: "2026-12-20", total: 50, change: 0 },
    ]);

    const branch1 = buildStockSeries(movements, 30, "loc-1");
    expect(branch1[branch1.length - 1].total).toBe(30);

    const branch2 = buildStockSeries(movements, 30, "loc-2");
    expect(branch2[branch2.length - 1].total).toBe(20);
  });

  it("uses Africa/Addis_Ababa day boundaries (UTC+3)", () => {
    const movements: StockMovement[] = [
      {
        id: "m-1",
        productId: "p-1",
        locationId: "loc-1",
        type: "OPENING_IMPORT",
        quantity: 10,
        // 21:30 UTC on Dec 19 = 00:30 EAT on Dec 20
        createdAt: "2026-12-19T21:30:00.000Z",
      },
    ];

    const series = buildStockSeries(movements, 30, "all");
    expect(series).toHaveLength(1);
    expect(series[0].date).toBe("2026-12-20");
  });
});

