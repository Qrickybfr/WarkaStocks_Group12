"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { fetchCurrentSession, logoutSession } from "@/components/auth/auth-api";

export const IDLE_LIMIT_MS = 30 * 60 * 1000;
const CHECK_EVERY_MS = 30 * 1000;
const KEEP_ALIVE_MS = 5 * 60 * 1000;
const LAST_ACTIVE_KEY = "warka_last_active";
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

/**
 * Signs the user out after 30 minutes without activity in any tab. While someone
 * is typing in a long form it also tells the server, which keeps its own limit.
 */
export function useIdleSignOut(enabled = true) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;
    let lastActive = Date.now();
    let lastKeepAlive = Date.now();
    let signingOut = false;

    const markActive = () => {
      const now = Date.now();
      if (now - lastActive < 1000) return;
      lastActive = now;
      try {
        window.localStorage.setItem(LAST_ACTIVE_KEY, String(now));
      } catch {
        // Without storage each tab keeps its own time.
      }
    };

    const check = () => {
      if (signingOut) return;
      let latest = lastActive;
      try {
        latest = Math.max(latest, Number(window.localStorage.getItem(LAST_ACTIVE_KEY)) || 0);
      } catch {
        // Use this tab's own time.
      }
      const now = Date.now();
      if (now - latest >= IDLE_LIMIT_MS) {
        signingOut = true;
        void logoutSession().then(() => {
          queryClient.clear();
          window.location.assign("/login?reason=idle");
        });
      } else if (latest > lastKeepAlive && now - lastKeepAlive >= KEEP_ALIVE_MS) {
        lastKeepAlive = now;
        void fetchCurrentSession();
      }
    };

    for (const name of ACTIVITY_EVENTS) {
      window.addEventListener(name, markActive, { passive: true });
    }
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    return () => {
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, markActive);
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, [enabled, queryClient]);
}
