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
    "warka-stocks-static-v2",
  ]);
  const fetchMock = vi.fn();

  const cacheObj = {
    put: cachePut,
    addAll: cacheAddAll,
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

  return { listeners, cachePut, cacheAddAll, cacheMatch, cacheDelete, fetchMock };
}

function makeRequest(url: string, opts: { mode?: string; headers?: Record<string, string> } = {}) {
  const headers = new Headers(opts.headers);
  return {
    url,
    method: "GET",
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
    expect(cacheDelete).not.toHaveBeenCalledWith("warka-stocks-static-v2");
  });

  it("never intercepts or caches /api, /api/*, or RSC payloads", () => {
    const { listeners, cachePut } = loadServiceWorker();
    const fetchListener = listeners.get("fetch")!;

    for (const req of [
      makeRequest("http://localhost:3000/api"),
      makeRequest("http://localhost:3000/api/v1/orders"),
      makeRequest("http://localhost:3000/dashboard?_rsc=abc123"),
      makeRequest("http://localhost:3000/orders", { headers: { RSC: "1" } }),
    ]) {
      const respondWith = vi.fn();
      fetchListener({ request: req, respondWith });
      expect(respondWith).not.toHaveBeenCalled();
    }
    expect(cachePut).not.toHaveBeenCalled();
  });

  it("does not cache signed-in navigation pages and falls back to /offline when offline", async () => {
    const { listeners, cachePut, cacheMatch, fetchMock } = loadServiceWorker();
    const fetchListener = listeners.get("fetch")!;

    const okResponse = new Response("<html>dashboard</html>", { status: 200 });
    Object.defineProperty(okResponse, "type", { value: "basic" });
    fetchMock.mockResolvedValueOnce(okResponse);

    let responded: Promise<Response> | undefined;
    fetchListener({
      request: makeRequest("http://localhost:3000/dashboard", { mode: "navigate" }),
      respondWith: (p: Promise<Response>) => {
        responded = p;
      },
    });
    const res = await responded;
    expect(res?.status).toBe(200);
    expect(cachePut).not.toHaveBeenCalled();

    const offlineHtml = new Response("<html>offline</html>", { status: 200 });
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    cacheMatch.mockResolvedValueOnce(offlineHtml);

    let offlineResPromise: Promise<Response> | undefined;
    fetchListener({
      request: makeRequest("http://localhost:3000/orders", { mode: "navigate" }),
      respondWith: (p: Promise<Response>) => {
        offlineResPromise = p;
      },
    });
    const offlineRes = await offlineResPromise;
    expect(cacheMatch).toHaveBeenCalledWith("/offline");
    expect(offlineRes).toBe(offlineHtml);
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
