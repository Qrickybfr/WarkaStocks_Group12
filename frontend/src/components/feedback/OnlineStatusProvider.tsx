"use client";

import { Wifi, WifiOff, X } from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useOnlineStatus } from "@/lib/hooks/platform/useOnlineStatus";

interface OnlineStatusContextValue {
  isOnline: boolean;
}

const OnlineStatusContext = createContext<OnlineStatusContextValue>({
  isOnline: true,
});

export function useNetworkStatus() {
  return useContext(OnlineStatusContext);
}

export function OnlineStatusProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const isOnline = useOnlineStatus();
  const [showRestoredBanner, setShowRestoredBanner] = useState(false);
  const wasOfflineRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Register Service Worker for PWA offline shell & asset caching
  // Register Service Worker only in production.
  // Remove old registrations and Warka caches during development.
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator)
    ) {
      return;
    }

    if (process.env.NODE_ENV !== "production") {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        registrations.forEach((registration) => {
          registration.unregister();
        });
      });

      caches.keys().then((keys) => {
        keys
          .filter((key) => key.startsWith("warka-stocks-"))
          .forEach((key) => caches.delete(key));
      });

      return;
    }

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch(() => {
        // Ignore registration failures in unsupported contexts.
      });
  }, []);

  // Track offline -> online transitions cleanly without duplicate alerts
  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      const showTimer = setTimeout(() => {
        setShowRestoredBanner(true);
      }, 0);
      timerRef.current = setTimeout(() => {
        setShowRestoredBanner(false);
        timerRef.current = null;
      }, 5000);
      return () => clearTimeout(showTimer);
    }
  }, [isOnline]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const showingRestored = isOnline && showRestoredBanner;

  return (
    <OnlineStatusContext.Provider value={{ isOnline }}>
      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="sticky top-0 z-50 w-full border-b border-warning/30 bg-warning-soft px-3 py-2 text-warning sm:px-6"
        >
          <div className="mx-auto flex max-w-7xl items-start gap-2.5 text-xs leading-snug sm:items-center sm:text-[13px]">
            <WifiOff className="mt-0.5 size-4 shrink-0 sm:mt-0" />
            <p className="min-w-0 flex-1 font-medium">
              You are offline. Cached pages remain viewable, but selling and
              stock-receiving operations are disabled until internet access
              returns.
            </p>
          </div>
        </div>
      )}

      {showingRestored && (
        <div
          role="status"
          aria-live="polite"
          className="sticky top-0 z-50 w-full border-b border-success/30 bg-success-soft px-3 py-2 text-success sm:px-6"
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2.5 text-xs leading-snug sm:text-[13px]">
            <div className="flex min-w-0 items-center gap-2.5">
              <Wifi className="size-4 shrink-0" />
              <p className="min-w-0 font-medium">
                Connection restored. Selling and stock-receiving operations are
                available again.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRestoredBanner(false)}
              aria-label="Dismiss restored connection notice"
              className="shrink-0 cursor-pointer rounded p-1 hover:bg-black/5"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>
      )}

      {children}
    </OnlineStatusContext.Provider>
  );
}
