"use client";
import { ApiProvider } from "@repo/api-client/react";
import { isApiError } from "@repo/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { api } from "../lib/api";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            // 4xx won't fix itself; retry only network/5xx once.
            retry: (n, e) => n < 1 && !(isApiError(e) && e.status < 500),
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <ApiProvider api={api}>{children}</ApiProvider>
    </QueryClientProvider>
  );
}
