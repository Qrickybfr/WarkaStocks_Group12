import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

type Handler = (event: unknown) => void;

function loadServiceWorker() {
  const code = fs.readFileSync(
    path.resolve(process.cwd(), "public/sw.js"),
    "utf8",
  );
  const listeners = new Map<string, Handler>();
  const cachePut = vi.fn().mockResolvedValue(undefined);
  const cacheAddAll = vi.fn().mockResolvedValue(undefined);
  const cacheMatch = vi.fn().mockResolvedValue(undefined);
  const cacheDelete = vi.fn().mockResolvedValue(true);
  const cacheKeys = vi.fn().mockResolvedValue([
    "warka-stocks-static-v1",
    "warka-stocks-pages-v1",
    "warka-stocks-static-v3",
  ]);
  const fetchMock = vi.fn();

  const dataMatch = vi.fn().mockResolvedValue(undefined);
  const cacheObj = {
    put: cachePut,
    addAll: cacheAddAll,
    match: dataMatch,
    delete: vi.fn().mockResolvedValue(true),
  };

  const sandbox = {
    URL,
    Response,
    Headers,
    self: {
      location: { origin: "http://localhost:3000" },
      addEventListener: (type: string, fn: Handler) => listeners.set(type, fn),
      skipWaiting: vi.fn().mockResolvedValue(undefined),
      clients: { claim: vi.fn().mockResolvedValue(undefined) },
    },
    caches: {
      open: vi.fn().mockResolvedValue(cacheObj),
      match: cacheMatch,
      keys: cacheKeys,
      delete: cacheDelete,
    },
    fetch: fetchMock,
  };

  vm.runInNewContext(code, sandbox);

  return { listeners, cachePut, dataMatch, cacheAddAll, cacheMatch, cacheDelete, fetchMock };
}

function makeRequest(url: string, opts: { method?: string; mode?: string; headers?: Record<string, string> } = {}) {
  const headers = new Headers(opts.headers);
  return {
    url,
    method: opts.method ?? "GET",
    mode: opts.mode ?? "cors",
    headers,
  };
}

describe("public/sw.js caching policy", () => {
  it("deletes legacy page caches on activate", async () => {
    const { listeners, cacheDelete } = loadServiceWorker();
    let waited: Promise<unknown> | undefined;
    listeners.get("activate")?.({
      waitUntil: (p: Promise<unknown>) => {
        waited = p;
      },
    });
    await waited;
    expect(cacheDelete).toHaveBeenCalledWith("warka-stocks-static-v1");
    expect(cacheDelete).toHaveBeenCalledWith("warka-stocks-pages-v1");
    expect(cacheDelete).not.toHaveBeenCalledWith("warka-stocks-static-v3");
  });

  /** Runs the fetch handler and waits for everything it started. */
  async function dispatch(
    sw: ReturnType<typeof loadServiceWorker>,
    request: ReturnType<typeof makeRequest>,
  ) {
    const waiting: Promise<unknown>[] = [];
    let responded: Promise<Response> | undefined;
    sw.listeners.get("fetch")!({
      request,
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
      waitUntil: (p: Promise<unknown>) => waiting.push(p),
    });
    const response = await responded;
    await Promise.all(waiting);
    return { intercepted: responded !== undefined, response };
  }

  const ORDERS_API = "http://localhost:3000/api/v1/orders";

  it("leaves other API calls, CSV files, changes and RSC payloads alone", async () => {
    const sw = loadServiceWorker();
    for (const req of [
      makeRequest("http://localhost:3000/api"),
      makeRequest("http://localhost:3000/api/v1/users"),
      makeRequest("http://localhost:3000/api/v1/admin/businesses"),
      makeRequest("http://localhost:3000/api/v1/reports/sales.csv"),
      makeRequest(ORDERS_API, { method: "POST" }),
      makeRequest("http://localhost:3000/dashboard?_rsc=abc123"),
      makeRequest("http://localhost:3000/orders", { headers: { RSC: "1" } }),
    ]) {
      expect((await dispatch(sw, req)).intercepted).toBe(false);
    }
    expect(sw.cachePut).not.toHaveBeenCalled();
    expect(sw.cacheDelete).not.toHaveBeenCalled();
  });

  it("saves the latest orders and shows them only when the network fails", async () => {
    const sw = loadServiceWorker();
    sw.fetchMock.mockResolvedValueOnce(new Response("[1]", { status: 200 }));
    await dispatch(sw, makeRequest(ORDERS_API));
    expect(sw.cachePut).toHaveBeenCalledTimes(1);
    expect(sw.dataMatch).not.toHaveBeenCalled();

    sw.dataMatch.mockResolvedValue(sw.cachePut.mock.calls[0][1]);
    sw.fetchMock.mockRejectedValueOnce(new Error("offline"));
    const { response } = await dispatch(sw, makeRequest(ORDERS_API));
    expect(await response!.text()).toBe("[1]");
  });

  it("does not show data that was saved more than a day ago", async () => {
    const sw = loadServiceWorker();
    sw.dataMatch.mockResolvedValue(
      new Response("[1]", {
        headers: { "x-warka-saved-at": String(Date.now() - 25 * 3_600_000) },
      }),
    );
    sw.fetchMock.mockRejectedValueOnce(new Error("offline"));
    await expect(dispatch(sw, makeRequest(ORDERS_API))).rejects.toThrow("offline");
  });

  it("deletes saved data on sign-in, sign-out, role change and a 401", async () => {
    const sw = loadServiceWorker();
    for (const action of ["login", "logout", "switch-role", "change-password"]) {
      await dispatch(
        sw,
        makeRequest(`http://localhost:3000/api/v1/auth/${action}`, { method: "POST" }),
      );
    }
    sw.fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    await dispatch(sw, makeRequest(ORDERS_API));
    expect(sw.cacheDelete.mock.calls).toEqual(
      Array(5).fill(["warka-stocks-data-v1"]),
    );
    expect(sw.cachePut).not.toHaveBeenCalled();
  });

  it("does not save an answer that arrives after sign-out", async () => {
    const sw = loadServiceWorker();
    let answer!: (response: Response) => void;
    sw.fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        answer = resolve;
      }),
    );
    const pending = dispatch(sw, makeRequest(ORDERS_API));
    await dispatch(
      sw,
      makeRequest("http://localhost:3000/api/v1/auth/logout", { method: "POST" }),
    );
    answer(new Response("[1]", { status: 200 }));
    await pending;
    expect(sw.cachePut).not.toHaveBeenCalled();
  });

  it("reopens a saved page offline and otherwise shows /offline", async () => {
    const sw = loadServiceWorker();
    const offlineHtml = new Response("offline page");
    sw.cacheMatch.mockResolvedValue(offlineHtml);
    sw.fetchMock.mockRejectedValue(new Error("offline"));
    const open = (path: string) =>
      dispatch(sw, makeRequest(`http://localhost:3000${path}`, { mode: "navigate" }));

    expect((await open("/stock")).response).toBe(offlineHtml);
    expect((await open("/settings/team")).response).toBe(offlineHtml);

    const saved = new Response("stock page", {
      headers: { "x-warka-saved-at": String(Date.now()) },
    });
    sw.dataMatch.mockResolvedValue(saved);
    expect((await open("/stock")).response).toBe(saved);
  });

  it("caches static assets under /_next/static/ and /icons/", async () => {
    const { listeners, cachePut, cacheMatch, fetchMock } = loadServiceWorker();
    const fetchListener = listeners.get("fetch")!;

    const jsResponse = new Response("console.log('hi')", { status: 200 });
    Object.defineProperty(jsResponse, "type", { value: "basic" });
    cacheMatch.mockResolvedValueOnce(undefined);
    fetchMock.mockResolvedValueOnce(jsResponse);

    let responded: Promise<Response> | undefined;
    fetchListener({
      request: makeRequest("http://localhost:3000/_next/static/chunks/app.js"),
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
    });
    await responded;
    await Promise.resolve();
    expect(cachePut).toHaveBeenCalledTimes(1);
  });
});
