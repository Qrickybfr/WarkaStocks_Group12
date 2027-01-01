import { PhotoImportClient } from "@/components/import/PhotoImportClient";
import { ReviewImportClient } from "@/components/import/ReviewImportClient";
import type { ExtractedRow } from "@/lib/hooks/inventory/use-import";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeApiState, installFakeApi } from "../../helpers/fake-api";
import { renderWithProviders } from "../../helpers/render";

const push = vi.fn();
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}));

function setup(rows?: ExtractedRow[]) {
  const state = createFakeApiState();
  state.products.push({
    id: "prod-mouse",
    sku: "MOU-1",
    name: "Wireless Mouse",
    categoryId: null,
    categoryName: null,
    unit: "Piece",
    price: "500.00",
    costPrice: "300.00",
    reorderPoint: 2,
    leadTimeDays: 0,
    isActive: true,
    imageUrl: null,
  });
  state.stockImport = {
    id: "imp-1",
    status: "DRAFT",
    createdAt: "2026-12-31T08:00:00.000Z",
    rows: rows ?? [
      {
        rawName: "wireless mouse",
        sku: null,
        quantity: 4,
        unit: "pcs",
        confidence: 0.95,
        matchedProductId: "prod-mouse",
        matchedProductName: "Wireless Mouse",
      },
      {
        rawName: "USB hub",
        sku: null,
        quantity: null,
        unit: "pcs",
        confidence: 0.4,
        matchedProductId: null,
        matchedProductName: null,
      },
    ],
  };
  installFakeApi(state);
  return userEvent.setup();
}

function callsTo(path: string) {
  return vi.mocked(fetch).mock.calls.filter(([url]) => String(url).endsWith(path));
}

describe("Photo import", () => {
  beforeEach(() => {
    push.mockClear();
    URL.createObjectURL = vi.fn(() => "blob:photo");
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the photo itself and opens the review page", async () => {
    const user = setup();
    const { container } = renderWithProviders(<PhotoImportClient />);
    const photo = new File(["x"], "list.png", { type: "image/png" });
    await user.upload(
      container.querySelector<HTMLInputElement>("input[type=file]")!,
      photo,
    );
    await user.click(screen.getByRole("button", { name: "Read this photo" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/ai/import/imp-1"));
    const [, init] = callsTo("/ai/import/extract")[0];
    expect(init?.body).toBe(photo);
    expect(new Headers(init?.headers).get("Content-Type")).toBe("image/png");
  });

  it("fills in prices read from the photo and leaves out a line about a sale", async () => {
    const base = {
      sku: null,
      unit: "pcs",
      confidence: 0.95,
      matchedProductId: null,
      matchedProductName: null,
    };
    const user = setup([
      { ...base, rawName: "Samsung Ultra", quantity: 10, costPrice: "9500.00", sellingPrice: null, sold: false },
      { ...base, rawName: "Samsung Ultra", quantity: 2, costPrice: null, sellingPrice: "10500.00", sold: true },
    ]);
    renderWithProviders(<ReviewImportClient importId="imp-1" doneHref="/products" />);

    const first = await screen.findByRole("listitem", { name: "Row 1" });
    expect(within(first).getByLabelText(/cost price/i)).toHaveValue("9500.00");
    const sale = screen.getByRole("listitem", { name: "Row 2" });
    expect(within(sale).getByText(/looks like a sale/i)).toBeInTheDocument();

    await user.type(within(first).getByLabelText("SKU"), "SAM-U");
    await user.type(within(first).getByLabelText(/selling price/i), "10500");
    await user.click(screen.getByRole("button", { name: "Confirm 1 row" }));
    await screen.findByRole("status");
    const [, init] = callsTo("/ai/import/confirm")[0];
    expect(JSON.parse(String(init?.body)).rows).toEqual([
      expect.objectContaining({ sku: "SAM-U", costPrice: "9500.00", quantity: 10 }),
    ]);
  });

  it("saves nothing until every row is complete, then sends all rows together", async () => {
    const user = setup();
    renderWithProviders(<ReviewImportClient importId="imp-1" doneHref="/products" />);

    const second = await screen.findByRole("listitem", { name: "Row 2" });
    expect(within(second).getByText(/hard to read/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Confirm 2 rows" }));
    expect(within(second).getByText(/enter a whole quantity/i)).toBeInTheDocument();
    expect(callsTo("/ai/import/confirm")).toHaveLength(0);

    await user.type(within(second).getByLabelText("Quantity to add"), "6");
    await user.type(within(second).getByLabelText("SKU"), "HUB-1");
    await user.type(within(second).getByLabelText(/selling price/i), "900");
    await user.type(within(second).getByLabelText(/cost price/i), "650.50");
    await user.click(screen.getByRole("button", { name: "Confirm 2 rows" }));

    expect(await screen.findByRole("status")).toHaveTextContent(
      "10 units added: 1 existing and 1 new products.",
    );
    // The draft is loaded again after saving; the result must stay on screen.
    await waitFor(() => expect(callsTo("/ai/import/imp-1")).toHaveLength(2));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("status")).toHaveTextContent("10 units added");
    const [, init] = callsTo("/ai/import/confirm")[0];
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
    expect(JSON.parse(String(init?.body))).toEqual({
      importId: "imp-1",
      locationId: "loc-main",
      rows: [
        { action: "UPDATE", productId: "prod-mouse", quantity: 4 },
        {
          action: "CREATE",
          name: "USB hub",
          sku: "HUB-1",
          unit: "pcs",
          price: "900",
          costPrice: "650.50",
          quantity: 6,
        },
      ],
    });
  });
});
