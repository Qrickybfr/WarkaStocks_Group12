
"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { StockProvider } from "@/lib/hooks/inventory/use-stocks";
import { OnlineStatusProvider } from "@/components/feedback/OnlineStatusProvider";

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
      })
  );

  return (
    <QueryClientProvider client={client}>
      <StockProvider>{children}</StockProvider>
    </QueryClientProvider>
  );
}
