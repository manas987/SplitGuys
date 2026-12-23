import { onlineManager } from "@tanstack/react-query";
import { useState } from "react";

// Spinner only while the user's own pull is in flight. Binding it to a query's isRefetching
// also spun it for background refetches (live sync, refocus), once per list on screen.
export function usePullRefresh(...refetch: (() => Promise<unknown>)[]) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    // Offline the refetch pauses until reconnect: the spinner would never stop (hunt #98). Still ask, without spinning.
    if (!onlineManager.isOnline()) return void Promise.allSettled(refetch.map((r) => r()));
    setRefreshing(true);
    void Promise.allSettled(refetch.map((r) => r())).finally(() => setRefreshing(false));
  };
  return { refreshing, onRefresh };
}
