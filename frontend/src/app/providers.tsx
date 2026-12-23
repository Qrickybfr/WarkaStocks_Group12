"use client";

import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { fetchCurrentSession } from "@/components/auth/auth-api";
import { ApiStatusBannerAndToasts } from "@/components/feedback/ApiStatusBannerAndToasts";
import { registerUnauthorizedHandler } from "@/lib/api/client";
import { StockProvider } from "@/lib/hooks/inventory/use-stocks";
import { syncRealSessionToTempBridge } from "@/lib/temp-store/session-store";

function SessionBridgeSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_API_URL?.trim()) return;
    void fetchCurrentSession()
      .then(() => queryClient.invalidateQueries({ queryKey: ["temp-session"] }))
      .catch(() => {
        // Best-effort bridge restore from /auth/me on refresh
      });
  }, [queryClient]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      client.clear();
      syncRealSessionToTempBridge(null);
    });
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [client]);

  return (
    <QueryClientProvider client={client}>
      <SessionBridgeSync />
      <StockProvider>{children}</StockProvider>
      <ApiStatusBannerAndToasts />
    </QueryClientProvider>
  );
}
