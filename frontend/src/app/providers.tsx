"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ApiStatusBannerAndToasts } from "@/components/feedback/ApiStatusBannerAndToasts";
import { registerUnauthorizedHandler } from "@/lib/api/client";
import { StockProvider } from "@/lib/hooks/inventory/use-stocks";
import { writeStoredBranch } from "@/lib/session-storage";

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
      writeStoredBranch(null);
      client.clear();
    });
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [client]);

  return (
    <QueryClientProvider client={client}>
      <StockProvider>{children}</StockProvider>
      <ApiStatusBannerAndToasts />
    </QueryClientProvider>
  );
}
