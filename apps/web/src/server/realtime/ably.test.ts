import { afterEach, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { bg } from "../mail/mail";
import { notify, realtimeIO, realtimeToken } from "./ably";

const KEY = "app1.key1:s3cret";
const saved = { key: process.env.ABLY_API_KEY, fetch: realtimeIO.fetch, after: bg.after };
afterEach(() => {
  saved.key === undefined ? delete process.env.ABLY_API_KEY : (process.env.ABLY_API_KEY = saved.key);
  realtimeIO.fetch = saved.fetch;
  bg.after = saved.after;
});

const part = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString());

test("token: HS256 JWT signed with the secret, kid = key name, subscribe-only on my channel, ≤ 1h", () => {
  process.env.ABLY_API_KEY = KEY;
  const [h, c, sig] = realtimeToken("u1")!.split(".");
  expect(createHmac("sha256", "s3cret").update(`${h}.${c}`).digest("base64url")).toBe(sig!);
  expect(part(h!)).toEqual({ alg: "HS256", typ: "JWT", kid: "app1.key1" });
  const claims = part(c!);
  expect(JSON.parse(claims["x-ably-capability"])).toEqual({ "user:u1": ["subscribe"] });
  expect(claims["x-ably-clientId"]).toBe("u1");
  expect(claims.exp - claims.iat).toBeLessThanOrEqual(3600);
});

test("token: null without a key", () => {
  delete process.env.ABLY_API_KEY;
  expect(realtimeToken("u1")).toBeNull();
});

test("notify: one batch POST after the response, deduped channels, as the identified 'server' client", async () => {
  process.env.ABLY_API_KEY = KEY;
  const tasks: Promise<unknown>[] = [];
  bg.after = (t) => void tasks.push(t());
  const calls: [string, RequestInit][] = [];
  realtimeIO.fetch = (async (u: string, i: RequestInit) => (calls.push([u, i]), new Response("{}"))) as typeof fetch;
  notify(["a", "b", "a"]);
  await Promise.all(tasks);
  expect(calls).toHaveLength(1);
  const [url, init] = calls[0]!;
  expect(url).toBe("https://rest.ably.io/messages");
  const [h, c] = (init.headers as Record<string, string>).authorization!.replace("Bearer ", "").split(".");
  expect(part(h!).kid).toBe("app1.key1");
  expect(part(c!)["x-ably-clientId"]).toBe("server");
  expect(JSON.parse(part(c!)["x-ably-capability"])).toEqual({ "user:*": ["publish"] });
  expect(JSON.parse(init.body as string)).toEqual({ channels: ["user:a", "user:b"], messages: { name: "changed" } });
});

test("notify: no key → no fetch; a failing fetch never throws", async () => {
  delete process.env.ABLY_API_KEY;
  let n = 0;
  realtimeIO.fetch = (async () => (n++, new Response("", { status: 500 }))) as unknown as typeof fetch;
  const tasks: Promise<unknown>[] = [];
  bg.after = (t) => void tasks.push(t());
  notify(["a"]);
  expect(n).toBe(0);
  process.env.ABLY_API_KEY = KEY;
  realtimeIO.fetch = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
  notify(["a"]);
  await Promise.all(tasks);
});

test("audit: a malformed key turns realtime off instead of throwing", () => {
  const prev = process.env.ABLY_API_KEY;
  process.env.ABLY_API_KEY = "no-colon-here";
  try {
    expect(realtimeToken("u1")).toBeNull();
  } finally {
    if (prev === undefined) delete process.env.ABLY_API_KEY; else process.env.ABLY_API_KEY = prev;
  }
});

test("notify: more than 100 users go out in batches of 100 channels (hunt #43)", async () => {
  process.env.ABLY_API_KEY = KEY;
  const tasks: Promise<unknown>[] = [];
  bg.after = (t) => void tasks.push(t());
  const calls: string[][] = [];
  realtimeIO.fetch = (async (_u: string, init: RequestInit) => {
    calls.push(JSON.parse(String(init.body)).channels);
    return new Response(null, { status: 201 });
  }) as typeof fetch;
  notify(Array.from({ length: 201 }, (_, i) => `u${i}`));
  await Promise.all(tasks);
  expect(calls.map((c) => c.length)).toEqual([100, 100, 1]);
});
