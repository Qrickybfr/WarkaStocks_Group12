"use client";

import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const CHECK_INTERVAL_MS = 15 * 60_000;
const MIN_GAP_MS = 60_000;

async function fetchServerVersion(): Promise<string | null> {
  try {
    const response = await fetch("/version.json", { cache: "no-store" });
    if (!response.ok) return null;
    const body: { version?: unknown } = await response.json();
    return typeof body.version === "string" ? body.version : null;
  } catch {
    return null; // offline, or the server is restarting
  }
}

/** Tells people who keep the app open that a newer version has been released. */
export function UpdatePrompt({
  currentVersion = process.env.NEXT_PUBLIC_APP_VERSION,
}: {
  currentVersion?: string;
}) {
  const [newVersion, setNewVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (!currentVersion) return;
    let lastCheck = 0;
    let stopped = false;

    async function check() {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastCheck < MIN_GAP_MS) return;
      lastCheck = Date.now();
      const version = await fetchServerVersion();
      if (!stopped && version) {
        setNewVersion(version === currentVersion ? null : version);
      }
    }

    void check();
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(onVisible, CHECK_INTERVAL_MS);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [currentVersion]);

  if (!newVersion || newVersion === dismissed) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-lg print:hidden"
    >
      <p className="min-w-0 flex-1 text-sm">
        <span className="font-semibold">A new version is ready.</span> Save your
        work, then refresh.
      </p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => setDismissed(newVersion)}
        >
          Later
        </Button>
        <Button type="button" onClick={() => window.location.reload()}>
          <RefreshCw className="size-4" />
          Refresh
        </Button>
      </div>
    </div>
  );
}
