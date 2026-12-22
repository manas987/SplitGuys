// Live sync over Ably without its SDK: tokens are JWTs we sign, pings are one REST batch publish.
import { createHmac } from "node:crypto";
import { channelFor, REALTIME_EVENT } from "@repo/core";
import { env } from "../env";
import { bg } from "../mail/mail";

/** Test seam. Under NODE_ENV=test nothing is sent unless a test swaps this in. */
export const realtimeIO: { fetch: typeof fetch | null } = { fetch: process.env.NODE_ENV === "test" ? null : fetch };

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** Ably JWT (HS256, kid = key name) signed with the key's secret. */
function jwt(key: string, clientId: string, capability: Record<string, string[]>, ttlSec: number): string {
  const [kid, secret] = key.split(":") as [string, string];
  const iat = Math.floor(Date.now() / 1000);
  const body = `${b64({ alg: "HS256", typ: "JWT", kid })}.${b64({
    iat,
    exp: iat + ttlSec,
    "x-ably-capability": JSON.stringify(capability),
    "x-ably-clientId": clientId,
  })}`;
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

let warnedKey = false;
/** The key if it has Ably's "<name>:<secret>" shape; a malformed one turns realtime off (with a warning), never a 500. */
function ablyKey(): string | undefined {
  const key = env().ABLY_API_KEY;
  if (!key || /^[^:]+:.+$/.test(key)) return key || undefined;
  if (!warnedKey) (warnedKey = true), console.warn("ABLY_API_KEY is malformed (expected <keyName>:<secret>): live sync is off");
  return undefined;
}

/** Ably JWT for one user: subscribe-only on their own channel, 1h. Null when realtime is off. */
export function realtimeToken(userId: string): string | null {
  const key = ablyKey();
  return key ? jwt(key, userId, { [channelFor(userId)]: ["subscribe"] }, 3600) : null;
}

/** After the response: ping each user's devices to refetch. Never throws; a lost ping is caught up on reconnect. */
export function notify(userIds: string[]): void {
  const key = ablyKey();
  if (!key || userIds.length === 0) return;
  const all = [...new Set(userIds)].map(channelFor);
  // Ably's batch publish takes at most 100 channels per request (a 200-member group needs two).
  for (let i = 0; i < all.length; i += 100) send(key, all.slice(i, i + 100));
}

function send(key: string, channels: string[]): void {
  bg.after(async () => {
    try {
      const r = await realtimeIO.fetch?.("https://rest.ably.io/messages", {
        method: "POST",
        // A token with a clientId, not Basic auth: apps that require identified clients reject anonymous publishes.
        headers: { authorization: `Bearer ${jwt(key, "server", { "user:*": ["publish"] }, 60)}`, "content-type": "application/json" },
        body: JSON.stringify({ channels, messages: { name: REALTIME_EVENT } }),
        signal: AbortSignal.timeout(5000), // a hung Ably must not keep the function alive
      });
      if (r && !r.ok) console.warn(`[realtime] Ably responded ${r.status}`);
    } catch (e) {
      console.warn("[realtime] ping failed", e);
    }
  });
}
