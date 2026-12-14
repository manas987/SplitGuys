import { HttpError } from "../../http/errors";
import type { AuthCtx as C } from "../../http/route";
import { realtimeToken } from "../../realtime/ably";

/** Ably token for my own channel; 503 REALTIME_OFF tells clients to stop trying (no key configured). */
export function token({ user }: C) {
  const t = realtimeToken(user.id);
  if (!t) throw new HttpError(503, "REALTIME_OFF", "Live sync is not configured");
  return { token: t };
}
