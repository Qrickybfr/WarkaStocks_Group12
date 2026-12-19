"use client";

import { Home, RefreshCw, WifiOff } from "lucide-react";
import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-8 text-center">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-warning-soft text-warning">
          <WifiOff className="size-7" />
        </div>

        <h1 className="mt-4 text-xl font-bold tracking-tight text-foreground">
          You are currently offline
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          This page has not been cached for offline viewing yet. Reconnect to
          the internet to load it, or return to a previously visited page.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <RefreshCw className="size-3.5" />
            <span>Retry Connection</span>
          </button>

          <Link
            href="/"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-input bg-card px-4 text-xs font-medium text-foreground hover:bg-muted/60"
          >
            <Home className="size-3.5" />
            <span>Go Home</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
