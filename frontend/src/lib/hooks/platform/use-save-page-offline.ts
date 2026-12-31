"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/**
 * Asks the service worker to keep a copy of the page being viewed. Moving
 * between pages inside the app never loads their HTML, so without this only
 * pages opened from the address bar could be reopened offline.
 */
export function useSavePageOffline() {
  const pathname = usePathname();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.controller?.postMessage({
      type: "SAVE_PAGE",
      url: window.location.href,
    });
  }, [pathname]);
}
