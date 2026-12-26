import { NextRequest } from "next/server";
import { afterEach, describe, expect, it } from "vitest";
import { proxy } from "@/proxy";

describe("proxy.ts PROXY_SECRET handling", () => {
  const prevSecret = process.env.PROXY_SECRET;
  const prevCookie = process.env.SESSION_COOKIE_NAME;

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.PROXY_SECRET;
    else process.env.PROXY_SECRET = prevSecret;
    if (prevCookie === undefined) delete process.env.SESSION_COOKIE_NAME;
    else process.env.SESSION_COOKIE_NAME = prevCookie;
  });

  it("strips browser-sent secret and injects server PROXY_SECRET on /api/* without redirecting", () => {
    process.env.PROXY_SECRET = "server-only-secret-at-least-32-chars-ok";
    process.env.SESSION_COOKIE_NAME = "ws_session";

    const req = new NextRequest("http://localhost:3000/api/v1/orders", {
      headers: {
        "x-warka-proxy-secret": "attacker-fake-secret",
      },
    });
    const res = proxy(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-request-x-warka-proxy-secret")).toBe(
      "server-only-secret-at-least-32-chars-ok",
    );
  });

  it("strips browser-sent secret even when PROXY_SECRET is unset (local dev)", () => {
    delete process.env.PROXY_SECRET;

    const req = new NextRequest("http://localhost:3000/api/v1/health/ready", {
      headers: {
        "x-warka-proxy-secret": "attacker-fake-secret",
      },
    });
    const res = proxy(req);

    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-request-x-warka-proxy-secret")).toBeNull();
  });

  it("still redirects unauthenticated page requests to /select-role and strips spoofed secret on public pages", () => {
    process.env.PROXY_SECRET = "server-only-secret-at-least-32-chars-ok";
    process.env.SESSION_COOKIE_NAME = "ws_session";

    const protectedReq = new NextRequest("http://localhost:3000/dashboard");
    const protectedRes = proxy(protectedReq);
    expect(protectedRes.status).toBe(307);
    expect(protectedRes.headers.get("location")).toContain("/select-role");

    const publicReq = new NextRequest("http://localhost:3000/select-role", {
      headers: { "x-warka-proxy-secret": "attacker-fake-secret" },
    });
    const publicRes = proxy(publicReq);
    expect(publicRes.status).toBe(200);
    expect(
      publicRes.headers.get("x-middleware-request-x-warka-proxy-secret"),
    ).toBeNull();
  });
});
