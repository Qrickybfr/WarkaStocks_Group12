import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

process.env.NEXT_PUBLIC_USE_MOCK_PRODUCTS = "true";
process.env.NEXT_PUBLIC_USE_MOCK_STOCK = "true";
process.env.NEXT_PUBLIC_USE_MOCK_ORDERS = "true";
process.env.NEXT_PUBLIC_USE_MOCK_CUSTOMERS = "true";
process.env.NEXT_PUBLIC_USE_MOCK_PURCHASES = "true";
process.env.NEXT_PUBLIC_USE_MOCK_SETTINGS = "true";
process.env.NEXT_PUBLIC_USE_MOCK_REPORTS = "true";
process.env.NEXT_PUBLIC_USE_MOCK_ADMIN = "true";
process.env.NEXT_PUBLIC_USE_MOCK_CHAT = "true";

export const mockRouter = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  forward: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

let mockPathname = "/";
let mockSearchParams = new URLSearchParams();
const mockCookieStore = new Map<string, string>();

export function setMockPathname(pathname: string) {
  mockPathname = pathname;
}

export function setMockSearchParams(params: Record<string, string> | string) {
  mockSearchParams = new URLSearchParams(params);
}

export function setMockCookie(name: string, value: string) {
  mockCookieStore.set(name, value);
}

export function clearMockCookies() {
  mockCookieStore.clear();
}

vi.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearchParams,
  redirect: vi.fn(),
  notFound: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => {
      const value = mockCookieStore.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
    getAll: () =>
      Array.from(mockCookieStore.entries()).map(([name, value]) => ({
        name,
        value,
      })),
    toString: () =>
      Array.from(mockCookieStore.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; "),
  }),
  headers: async () => new Headers(),
}));

if (typeof window !== "undefined") {
  if (!window.matchMedia) {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  }

  if (!window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}

afterEach(() => {
  cleanup();
  if (typeof window !== "undefined") {
    window.sessionStorage.clear();
  }
  if (typeof document !== "undefined") {
    for (const raw of document.cookie.split(";")) {
      const name = raw.split("=")[0]?.trim();
      if (name) {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
      }
    }
  }
  mockCookieStore.clear();
  mockPathname = "/";
  mockSearchParams = new URLSearchParams();
  vi.clearAllMocks();
});

