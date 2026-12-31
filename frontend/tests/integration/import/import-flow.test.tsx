import { PhotoImportClient } from "@/components/import/PhotoImportClient";
import { ReviewImportClient } from "@/components/import/ReviewImportClient";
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

function setup() {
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
    rows: [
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
