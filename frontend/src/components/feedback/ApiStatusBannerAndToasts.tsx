"use client";

import { useSyncExternalStore } from "react";
import { AlertCircle, Loader2, X } from "lucide-react";
import {
  dismissApiErrorToast,
  getApiNotificationSnapshot,
  subscribeApiNotifications,
} from "@/lib/api/notifications";

const SERVER_SNAPSHOT = { slowRequests: 0, toasts: [] };

export function ApiStatusBannerAndToasts() {
  const { slowRequests, toasts } = useSyncExternalStore(
    subscribeApiNotifications,
    getApiNotificationSnapshot,
    () => SERVER_SNAPSHOT,
  );

  if (slowRequests === 0 && toasts.length === 0) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      {slowRequests > 0 && (
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-lg border border-border bg-card px-3.5 py-2.5 text-sm text-foreground shadow-lg">
          <Loader2 className="size-4 shrink-0 animate-spin text-primary" aria-hidden="true" />
          <span>Waking up the server...</span>
        </div>
      )}

      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="alert"
          className="pointer-events-auto flex items-start gap-2.5 rounded-lg border border-destructive/30 bg-card px-3.5 py-3 text-sm text-foreground shadow-lg"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="font-medium leading-snug text-foreground">{toast.message}</p>
            {toast.requestId && (
              <p className="mt-1 text-xs text-muted-foreground">
                Report id: <span className="font-mono">{toast.requestId}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => dismissApiErrorToast(toast.id)}
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
