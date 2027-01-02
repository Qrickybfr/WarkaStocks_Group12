import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import {
  ROLE_HOME,
  canAccess,
  getNav,
  isPublicPath,
} from "@/lib/permissions";
import { proxy } from "@/proxy";

describe("permissions and ROLE_HOME", () => {
  it("defines the expected home route for every role", () => {
    expect(ROLE_HOME).toEqual({
      SUPER_ADMIN: "/admin/dashboard",
      BUSINESS_ADMIN: "/dashboard",
      STOREKEEPER: "/stock",
      SALES_REP: "/orders/new",
    });
  });

  it("enforces route access using longest prefix match and denies unknown routes", () => {
    expect(canAccess("SUPER_ADMIN", "/admin/approvals")).toBe(true);
    expect(canAccess("SUPER_ADMIN", "/dashboard")).toBe(false);

    expect(canAccess("BUSINESS_ADMIN", "/dashboard")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/products")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/orders")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/orders/new")).toBe(false);
    expect(canAccess("BUSINESS_ADMIN", "/stock")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/stock/adjust")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/stock/transfer")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/reports")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/reports/overview")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/ai/restock")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/purchases")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/purchases/new")).toBe(true);
    expect(canAccess("BUSINESS_ADMIN", "/purchases/po-1")).toBe(true);

    expect(canAccess("STOREKEEPER", "/stock")).toBe(true);
    expect(canAccess("STOREKEEPER", "/stock/adjust")).toBe(true);
    expect(canAccess("STOREKEEPER", "/stock/transfer")).toBe(true);
    expect(canAccess("STOREKEEPER", "/purchases")).toBe(true);
    expect(canAccess("STOREKEEPER", "/purchases/123")).toBe(true);
    expect(canAccess("STOREKEEPER", "/purchases/new")).toBe(false);
    expect(canAccess("STOREKEEPER", "/ai/restock")).toBe(false);
    expect(canAccess("STOREKEEPER", "/reports")).toBe(true);
    expect(canAccess("STOREKEEPER", "/reports/overview")).toBe(false);
    expect(canAccess("STOREKEEPER", "/orders/new")).toBe(false);

    expect(canAccess("SALES_REP", "/orders/new")).toBe(true);
    expect(canAccess("SALES_REP", "/orders")).toBe(true);
    expect(canAccess("SALES_REP", "/customers/c-1")).toBe(true);
    expect(canAccess("SALES_REP", "/reports")).toBe(false);
    expect(canAccess("SALES_REP", "/reports/overview")).toBe(false);
    expect(canAccess("SALES_REP", "/ai/restock")).toBe(false);
    expect(canAccess("SALES_REP", "/purchases")).toBe(false);
    expect(canAccess("SALES_REP", "/stock")).toBe(false);

    expect(canAccess("BUSINESS_ADMIN", "/unknown-route")).toBe(false);
  });

  it("returns exact sidebar items per role with Restock, Purchasing, and Reports on Owner", () => {
    const ownerNav = getNav("BUSINESS_ADMIN");
    expect(ownerNav.map((i) => i.label)).toEqual([
      "Dashboard",
      "Products",
      "Stock",
      "Customers",
      "Orders",
      "Purchasing",
      "Import Stock",
      "Restock",
      "Reports",
      "Settings",
    ]);
    expect(ownerNav.find((i) => i.label === "Reports")?.href).toBe(
      "/reports/overview",
    );

    const storekeeperNav = getNav("STOREKEEPER");
    expect(storekeeperNav.map((i) => i.label)).toEqual([
      "Products",
      "Stock",
      "Transfer",
      "Purchasing",
      "Import Stock",
      "Stock Report",
    ]);
    expect(
      storekeeperNav.some((i) => i.href === "/stock/adjust" || i.label === "Adjust"),
    ).toBe(false);
    expect(
      storekeeperNav.some((i) => i.href === "/ai/restock" || i.label === "Restock"),
    ).toBe(false);
    expect(storekeeperNav.find((i) => i.label === "Stock Report")?.href).toBe(
      "/reports?view=stock",
    );

    const salesNav = getNav("SALES_REP");
    expect(salesNav.map((i) => i.label)).toEqual([
      "New Sale",
      "Orders",
      "Customers",
    ]);
    expect(salesNav.some((i) => i.href.startsWith("/reports"))).toBe(false);
  });
});

describe("proxy middleware", () => {
  it("allows public paths without a session cookie", () => {
    expect(isPublicPath("/select-role")).toBe(true);
    const req = new NextRequest("http://localhost:3000/select-role");
    const res = proxy(req);
    expect(res.headers.get("location")).toBeNull();
  });

  it("redirects signed-out users on protected paths to /login", () => {
    const req = new NextRequest("http://localhost:3000/dashboard");
    const res = proxy(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "http://localhost:3000/login",
    );
  });

  it("forwards x-pathname header when a session cookie is present", () => {
    const req = new NextRequest("http://localhost:3000/stock", {
      headers: { cookie: "warka_session=abc" },
    });
    const res = proxy(req);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-request-x-pathname")).toBe("/stock");
  });
});

