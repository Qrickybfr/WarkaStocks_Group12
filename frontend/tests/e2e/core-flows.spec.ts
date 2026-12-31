import { expect, test, type Page } from "@playwright/test";

const PASSWORD = process.env.E2E_PASSWORD || "Password123!";
const RUN_ID = Date.now().toString(36).slice(-5).toUpperCase();

async function loginAs(
  page: Page,
  email: string,
  expectedUrl: RegExp,
): Promise<void> {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  await page.locator('button[type="submit"]').first().click();
  await expect(page).toHaveURL(expectedUrl, { timeout: 15_000 });
}

async function selectOption(
  page: Page,
  label: RegExp,
  option: RegExp,
): Promise<void> {
  const trigger = page.getByRole("combobox", { name: label }).first();
  await trigger.click();
  const opt = page.getByRole("option", { name: option }).first();
  await expect(opt).toBeVisible({ timeout: 8_000 });
  await opt.click();
}

test.describe.serial("Warka Stocks core end-to-end flows", () => {
  const productName = `E2E Cable ${RUN_ID}`;
  const productSku = `E2E-${RUN_ID}`;
  const customerName = `E2E Customer ${RUN_ID}`;
  const supplierName = `E2E Supplier ${RUN_ID}`;
  let issuedPoUrl = "";

  test("1. Storekeeper logs in and creates a product via UI", async ({
    page,
  }) => {
    await loginAs(page, "store@mida.et", /\/stock/);
    await page.goto("/products");
    await page.getByRole("button", { name: /add product/i }).first().click();

    await page.getByPlaceholder("e.g. SKU-1042").fill(productSku);
    await page.getByPlaceholder("Enter product name").fill(productName);
    await page.getByPlaceholder("e.g. Piece, Carton, Bottle").fill("pcs");
    const priceInputs = page.getByPlaceholder("0.00");
    await priceInputs.nth(0).fill("500");
    await priceInputs.nth(1).fill("300");

    await page
      .getByRole("button", { name: /save product|create product|add product/i })
      .last()
      .click();
    await expect(page.getByText(productName).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("2. Sales Rep logs in, creates a customer, places/completes and places/cancels orders via UI", async ({
    page,
  }) => {
    await loginAs(page, "sales@mida.et", /\/orders/);

    // Create customer via UI
    await page.goto("/customers");
    await page.getByRole("button", { name: /add customer/i }).first().click();
    await page.getByPlaceholder("Customer name").fill(customerName);
    await page.getByPlaceholder("0911...").fill("+251911556677");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /add customer/i })
      .click();
    await expect(page.getByText(customerName).first()).toBeVisible({
      timeout: 15_000,
    });

    // Place order 1 -> Complete via UI
    await page.goto("/orders/new");
    await page.getByRole("button", { name: /Mida Mobile Product 1\b/i }).first().click();
    await page.getByRole("button", { name: /^confirm sale$/i }).click();
    await expect(page.getByText(/sale confirmed successfully/i)).toBeVisible({ timeout: 15_000 });
    await page.goto("/orders");
    await page.locator('a[href^="/orders/"]:not([href="/orders/new"])').first().click();
    await expect(page).toHaveURL(/\/orders\/(?!new$)[^/]+$/, { timeout: 15_000 });
    await page.getByRole("button", { name: /mark complete/i }).first().click();
    await expect(page.getByText(/completed/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // Place order 2 -> Cancel via UI
    await page.goto("/orders/new");
    await page.getByRole("button", { name: /Mida Mobile Product 1\b/i }).first().click();
    await page.getByRole("button", { name: /^confirm sale$/i }).click();
    await expect(page.getByText(/sale confirmed successfully/i)).toBeVisible({ timeout: 15_000 });
    await page.goto("/orders");
    await page.locator('a[href^="/orders/"]:not([href="/orders/new"])').first().click();
    await expect(page).toHaveURL(/\/orders\/(?!new$)[^/]+$/, { timeout: 15_000 });
    await page.getByRole("button", { name: /^cancel order$/i }).first().click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /^cancel order$/i })
      .click();
    await expect(page.getByText(/cancelled/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // Verify Sales Rep gets 403 on sales report
    const status = await page.evaluate(
      async () =>
        (await fetch("/api/v1/reports/sales", { credentials: "include" }))
          .status,
    );
    expect(status).toBe(403);
  });

  test("3. Owner logs in, creates and issues a PO, and creates and cancels a second PO via UI", async ({
    page,
  }) => {
    await loginAs(page, "owner@mida.et", /\/dashboard/);

    async function fillPoForm(qty: string) {
      await page.goto("/purchases/new");
      await page
        .getByPlaceholder("Enter supplier name or choose previous")
        .fill(supplierName);
      await page.getByPlaceholder("+251911...").fill("+251922112233");
      await selectOption(page, /deliver to branch/i, /Main Depot/i);

      await page.getByPlaceholder("Enter product name").first().fill(productName);
      const suggestion = page
        .getByRole("button", { name: new RegExp(productName, "i") })
        .first();
      if (await suggestion.isVisible().catch(() => false)) {
        await suggestion.click();
      }
      await page.locator('input[id="po-item-0-quantityOrdered"], input[type="number"]').last().fill(qty);
      await page.getByRole("button", { name: /^issue order$/i }).click();
      await expect(page).toHaveURL(/\/purchases$/, { timeout: 15_000 });
      await page.locator('a[href^="/purchases/"]:not([href="/purchases/new"])').first().click();
      await expect(page).toHaveURL(/\/purchases\/(?!new$)[^/]+$/, { timeout: 15_000 });
    }

    // PO #1: Create & auto-issue via NewPurchaseContainer -> confirm issued state
    await fillPoForm("5");
    issuedPoUrl = page.url();
    await expect(page.getByText(/pending|issued/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // PO #2: Create & auto-issue -> Cancel via UI
    await fillPoForm("2");
    await page.getByRole("button", { name: /^cancel$/i }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /cancel order|confirm|cancel/i })
      .last()
      .click();
    await expect(page.getByText(/cancelled/i).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("4. Storekeeper receives stock on the issued PO via UI", async ({
    page,
  }) => {
    expect(issuedPoUrl).toBeTruthy();
    await loginAs(page, "store@mida.et", /\/stock/);
    await page.goto(issuedPoUrl);
    await page.getByRole("button", { name: /^received$/i }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /confirm|received|receive/i })
      .last()
      .click();
    await expect(page.getByText(/received/i).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("5. Owner opens sales report and downloads CSV; Super Admin logs into admin dashboard", async ({
    page,
  }) => {
    await loginAs(page, "owner@mida.et", /\/dashboard/);
    await page.goto("/reports");
    await expect(
      page.getByRole("heading", { name: /sales report/i }),
    ).toBeVisible({ timeout: 15_000 });
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 15_000 }),
      page.getByRole("button", { name: /export csv/i }).first().click(),
    ]);
    expect(dl.suggestedFilename()).toMatch(/^sales-.*\.csv$/);

    await loginAs(page, "superadmin@warka.et", /\/admin/);
    await page.goto("/admin/dashboard");
    await expect(page.getByText(/total businesses/i).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("6. Public pages make no /auth/me 401 request; Photo Import opens; Restock loads", async ({
    page,
  }) => {
    const authMe401s: string[] = [];
    page.on("response", (res) => {
      if (res.url().includes("/api/v1/auth/me") && res.status() === 401) {
        authMe401s.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.context().clearCookies();
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.goto("/login");
    await page.waitForLoadState("networkidle");
    expect(authMe401s).toEqual([]);

    await loginAs(page, "store@mida.et", /\/stock/);
    await page.goto("/ai/import");
    await page.getByRole("button", { name: /enter manually/i }).click();
    await expect(
      page.getByRole("heading", { name: /enter stock rows/i }),
    ).toBeVisible({ timeout: 15_000 });

    await loginAs(page, "owner@mida.et", /\/dashboard/);
    await page.goto("/ai/restock");
    await expect(page.getByRole("heading", { name: /^restock$/i })).toBeVisible({
      timeout: 15_000,
    });
  });

  test("7. Owner dismisses a restock suggestion, sees it on Dismissed tab, restores it, and sees it back under Open", async ({
    page,
  }) => {
    const restockProductName = `E2E Restock ${RUN_ID}`;
    const restockProductSku = `E2E-RST-${RUN_ID}`;
    const dismissReason = `Ordered offline ${RUN_ID}`;

    await loginAs(page, "owner@mida.et", /\/dashboard/);

    // Ensure a low-stock product exists in the real local DB so an open restock suggestion is shown
    const createStatus = await page.evaluate(
      async ({ name, sku }) => {
        const res = await fetch("/api/v1/products", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sku,
            name,
            unit: "pcs",
            price: "250.00",
            costPrice: "150.00",
            reorderPoint: 20,
            leadTimeDays: 5,
          }),
        });
        return res.status;
      },
      { name: restockProductName, sku: restockProductSku },
    );
    expect(createStatus).toBe(201);

    await page.goto("/ai/restock");
    await expect(page.getByRole("heading", { name: /^restock$/i })).toBeVisible({
      timeout: 15_000,
    });

    const openCard = page.locator("article", { hasText: restockProductName });
    await expect(openCard).toBeVisible({ timeout: 15_000 });

    // Dismiss the suggestion with a reason
    await openCard.getByRole("button", { name: /^dismiss$/i }).click();
    await openCard.getByLabel(/dismissal reason/i).fill(dismissReason);
    await openCard.getByRole("button", { name: /^dismiss$/i }).click();

    await expect(openCard).not.toBeVisible({ timeout: 15_000 });

    // Reload to verify the dismissal persisted in PostgreSQL, then view Dismissed tab
    await page.reload();
    await expect(page.getByRole("heading", { name: /^restock$/i })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole("tab", { name: /dismissed/i }).click();

    const dismissedCard = page.locator("article", { hasText: restockProductName });
    await expect(dismissedCard).toBeVisible({ timeout: 15_000 });
    await expect(dismissedCard.getByText(dismissReason)).toBeVisible();

    // Restore the suggestion and confirm it returns to Open
    await dismissedCard.getByRole("button", { name: /^restore$/i }).click();
    await expect(dismissedCard).not.toBeVisible({ timeout: 15_000 });

    await page.getByRole("tab", { name: /open/i }).click();
    await expect(
      page.locator("article", { hasText: restockProductName }),
    ).toBeVisible({ timeout: 15_000 });
  });

  test("8. Sales Rep saves a pending order, edits it and confirms it", async ({
    page,
  }) => {
    await loginAs(page, "sales@mida.et", /\/orders/);
    await page.goto("/orders/new");
    await page.getByRole("button", { name: /Mida Mobile Product 1\b/i }).first().click();
    await page.getByRole("button", { name: /^save as pending$/i }).click();
    await expect(page.getByText(/pending/i).first()).toBeVisible({ timeout: 15_000 });

    await page.goto("/orders");
    await page.locator('a[href^="/orders/"]:not([href="/orders/new"])').first().click();
    await page.getByRole("link", { name: /^edit/i }).first().click();
    await expect(page).toHaveURL(/\/orders\/[^/]+\/edit$/, { timeout: 15_000 });
    await page.goBack();
    await page.getByRole("button", { name: /^confirm/i }).first().click();
    await expect(page.getByRole("button", { name: /mark complete/i }).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("9. Owner compares branches in the sales and purchase reports", async ({
    page,
  }) => {
    await loginAs(page, "owner@mida.et", /\/dashboard/);
    await page.goto("/reports?view=sales");
    await selectOption(page, /^branch$/i, /all branches/i);
    await expect(page.getByText("Sales by branch")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("link", { name: "Purchases" }).click();
    await expect(
      page.getByRole("heading", { name: /purchase report/i }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(supplierName).first()).toBeVisible({ timeout: 15_000 });
  });
});
