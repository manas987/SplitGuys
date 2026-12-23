"use client";
import { ApiProvider, CACHE_KEY, onRestored, persistOptions, queryDefaults, registerQueue, watchConflicts } from "@repo/api-client/react";
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import { toast } from "../lib/toast";

// Offline-first: the cache and queued writes live in localStorage (see api-client offline.ts).
export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => {
    const qc = new QueryClient({ defaultOptions: queryDefaults });
    registerQueue(qc, api);
    watchConflicts(qc, (m) => toast(m));
    return qc;
  });
  // No storage during server render: the cache is restored in the browser only.
  const [persist] = useState(() => persistOptions(typeof window === "undefined" ? undefined : window.localStorage));
  useEffect(() => {
    onlineManager.setOnline(navigator.onLine); // React Query assumes online until the first event
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js");
    // Signed out in another tab (it drops the cache): this tab must not write the old user's cache back, or send
    // their queued writes under the next sign-in (raw x-auth-sessions). Drop ours and go to sign-in.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== CACHE_KEY || e.newValue !== null) return;
      client.clear();
      window.location.replace("/login");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [client]);
  return (
    <PersistQueryClientProvider client={client} persistOptions={persist} onSuccess={() => onRestored(client)}>
      <ApiProvider api={api}>{children}</ApiProvider>
    </PersistQueryClientProvider>
  );
}
