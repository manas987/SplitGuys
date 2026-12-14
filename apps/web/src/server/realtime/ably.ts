// Live sync over Ably without its SDK: tokens are JWTs we sign, pings are one REST batch publish.
import { createHmac } from "node:crypto";
import { channelFor, REALTIME_EVENT } from "@repo/core";
import { env } from "../env";
import { bg } from "../mail/mail";

/** Test seam. Under NODE_ENV=test nothing is sent unless a test swaps this in. */
export const realtimeIO: { fetch: typeof fetch | null } = { fetch: process.env.NODE_ENV === "test" ? null : fetch };

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** Ably JWT for one user: subscribe-only on their own channel, 1h. Null when realtime is off. */
export function realtimeToken(userId: string): string | null {
  const key = env().ABLY_API_KEY;
  if (!key) return null;
  const [kid, secret] = key.split(":") as [string, string];
  const iat = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: "HS256", typ: "JWT", kid })}.${b64({
    iat,
    exp: iat + 3600,
    "x-ably-capability": JSON.stringify({ [channelFor(userId)]: ["subscribe"] }),
    "x-ably-clientId": userId,
  })}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

/** After the response: ping each user's devices to refetch. Never throws; a lost ping is caught up on reconnect. */
export function notify(userIds: string[]): void {
  const key = env().ABLY_API_KEY;
  if (!key || userIds.length === 0) return;
  const channels = [...new Set(userIds)].map(channelFor);
  bg.after(async () => {
    try {
      const r = await realtimeIO.fetch?.("https://rest.ably.io/messages", {
        method: "POST",
        headers: { authorization: `Basic ${btoa(key)}`, "content-type": "application/json" },
        body: JSON.stringify({ channels, messages: { name: REALTIME_EVENT } }),
      });
      if (r && !r.ok) console.warn(`[realtime] Ably responded ${r.status}`);
    } catch (e) {
      console.warn("[realtime] ping failed", e);
    }
  });
}
