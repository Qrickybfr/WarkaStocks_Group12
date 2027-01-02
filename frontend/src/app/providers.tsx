"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ApiStatusBannerAndToasts } from "@/components/feedback/ApiStatusBannerAndToasts";
import { OnlineStatusProvider } from "@/components/feedback/OnlineStatusProvider";
import { UpdatePrompt } from "@/components/feedback/UpdatePrompt";
import { registerUnauthorizedHandler } from "@/lib/api/client";
import { startMonitoring } from "@/lib/monitoring";
import { writeStoredBranch } from "@/lib/session-storage";

if (typeof window !== "undefined") startMonitoring();

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            // Ask even without a connection: the service worker answers with
            // the last loaded data.
            networkMode: "offlineFirst",
          },
          mutations: {
            // Fail at once offline instead of sending the change later.
            networkMode: "always",
          },
        },
      }),
  );

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      writeStoredBranch(null);
      client.clear();
    });
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [client]);

  return (
    <QueryClientProvider client={client}>
      <OnlineStatusProvider>{children}</OnlineStatusProvider>
      <ApiStatusBannerAndToasts />
      {process.env.NODE_ENV === "production" && <UpdatePrompt />}
    </QueryClientProvider>
  );
}
