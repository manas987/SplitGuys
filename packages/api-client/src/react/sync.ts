// Live sync: one WebSocket per signed-in device (Ably). The server pings `user:<me>` whenever
// something I can see changes; we then refetch. Pings carry no data, so a missed one only costs freshness.
import { channelFor, REALTIME_EVENT } from "@repo/core";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { createClient } from "@ably/pubsub-device";
import { useEffect } from "react";
import type { Api } from "../endpoints.ts";
import { isApiError } from "../errors.ts";
import { useApi } from "./ApiProvider.tsx";

/** Connects, refetches on pings and on every re-connect (catches up on anything missed). Returns stop(). */
export function startLiveSync(api: Api, qc: QueryClient, myId: string, connect: typeof createClient = createClient): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = () => {
    clearTimeout(timer);
    // One refetch per burst (imports, my own write + its ping). FX rates don't change with my data.
    timer = setTimeout(() => void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "fx" }), 300);
  };
  const ably = connect({
    authCallback: (_, cb) =>
      api.realtime.token().then(
        (r) => cb(null, r.token),
        // 403 tells Ably to give up: only for "no key on the server" or signed out. A proxy 503/404 mid-deploy or a
        // firewall 403 is transient, so it retries (hunt #39: one bad reply switched live sync off for good).
        (e) => cb({ statusCode: isApiError(e, "REALTIME_OFF") || isApiError(e, "UNAUTHENTICATED") ? 403 : 500, code: 40170, message: String(e) } as never, null),
      ),
  });
  // Rejects when the attach fails (realtime off, or closed before attaching): nothing to do but not crash.
  void Promise.resolve(ably.channels.get(channelFor(myId)).subscribe(REALTIME_EVENT, refresh)).catch(() => {});
  // App start already refetched (onRestored), so a quick first connect needs nothing; a late one (slow network,
  // token retries) may have missed pings in between and catches up (hunt #40).
  const started = Date.now();
  let first = true;
  ably.connection.on("connected", () => { if (!first || Date.now() - started > 5_000) refresh(); first = false; });
  return () => {
    clearTimeout(timer);
    ably.close();
  };
}

export function useLiveSync(myId: string | undefined): void {
  const api = useApi();
  const qc = useQueryClient();
  useEffect(() => (myId ? startLiveSync(api, qc, myId) : undefined), [api, qc, myId]);
}
