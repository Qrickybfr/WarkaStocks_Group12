"use client";

import { useEffect } from "react";
import { getApiBaseUrl } from "@/lib/api/client";

export function BackendWarmup() {
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_API_URL?.trim()) return;
    fetch(`${getApiBaseUrl()}/health/live`, {
      method: "GET",
      credentials: "include",
    }).catch(() => {
      // Best-effort warm-up only; ignore failures
    });
  }, []);

  return null;
}
