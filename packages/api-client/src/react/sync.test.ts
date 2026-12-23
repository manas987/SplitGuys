import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { createApi } from "../endpoints.ts";
import { fakeFetch, json } from "../testUtils.ts";
import { startLiveSync } from "./sync.ts";

class FakeAbly {
  static last: FakeAbly;
  handlers: Record<string, () => void> = {};
  channel = "";
  closed = false;
  token: unknown;
  constructor(o: { authCallback: (p: unknown, cb: (e: unknown, t: unknown) => void) => void }) {
    FakeAbly.last = this;
    o.authCallback({}, (e, t) => (this.token = e ?? t));
  }
  channels = { get: (name: string) => ((this.channel = name), { subscribe: (ev: string, fn: () => void) => (this.handlers[ev] = fn) }) };
  connection = { on: (ev: string, fn: () => void) => (this.handlers[ev] = fn) };
  close() { this.closed = true; }
}

// Fake timers: the 300 ms debounce is stepped exactly, never raced against a real clock (T-05).
const wait = async (ms: number) => {
  jest.advanceTimersByTime(ms);
  for (let i = 0; i < 5; i++) await Promise.resolve(); // let token/auth promises settle
};
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("pings and reconnects refetch, debounced into one call per burst; the first connect doesn't", async () => {
  const f = fakeFetch(() => json(200, { token: "jwt" }));
  const qc = new QueryClient();
  let n = 0;
  qc.invalidateQueries = (async () => void n++) as never;
  const stop = startLiveSync(createApi({ baseUrl: "", fetch: f.fetch }), qc, "u1", ((o: never) => new FakeAbly(o)) as never);
  const a = FakeAbly.last;
  await wait(0);
  expect(a.token).toBe("jwt");
  expect(a.channel).toBe("user:u1");
  a.handlers.connected!();
  await wait(350);
  expect(n).toBe(0);
  a.handlers.changed!();
  a.handlers.changed!();
  a.handlers.connected!();
  await wait(350);
  expect(n).toBe(1);
  stop();
  expect(a.closed).toBe(true);
});

test("no Ably key on the server (503) → auth error marked 403 so Ably stops retrying", async () => {
  const f = fakeFetch(() => json(503, { error: { code: "REALTIME_OFF", message: "off" } }));
  startLiveSync(createApi({ baseUrl: "", fetch: f.fetch }), new QueryClient(), "u1", ((o: never) => new FakeAbly(o)) as never)();
  await wait(0);
  expect(FakeAbly.last.token).toMatchObject({ statusCode: 403 });
});

test("pings refetch everything except fx (rates don't change with my data)", async () => {
  const qc = new QueryClient();
  qc.setQueryData(["fx"], {});
  qc.setQueryData(["groups"], []);
  startLiveSync(createApi({ baseUrl: "", fetch: fakeFetch(() => json(200, { token: "jwt" })).fetch }), qc, "u1", ((o: never) => new FakeAbly(o)) as never);
  FakeAbly.last.handlers.changed!();
  await wait(350);
  expect(qc.getQueryState(["fx"])!.isInvalidated).toBe(false);
  expect(qc.getQueryState(["groups"])!.isInvalidated).toBe(true);
});

test("hunt #39: a transient 503/403 from a proxy is retried, not treated as 'realtime off'", async () => {
  for (const [status, code] of [[503, "INTERNAL"], [403, "FORBIDDEN"], [404, "NOT_FOUND"]] as const) {
    const f = fakeFetch(() => json(status, { error: { code, message: "x" } }));
    startLiveSync(createApi({ baseUrl: "", fetch: f.fetch }), new QueryClient(), "u1", ((o: never) => new FakeAbly(o)) as never)();
    await wait(0);
    expect(FakeAbly.last.token).toMatchObject({ statusCode: 500 });
  }
});

test("hunt #40: a first connect that comes late (> 5 s) catches up on pings it missed", async () => {
  const qc = new QueryClient();
  let n = 0;
  qc.invalidateQueries = (async () => void n++) as never;
  const realNow = Date.now;
  const t0 = realNow();
  try {
    startLiveSync(createApi({ baseUrl: "", fetch: fakeFetch(() => json(200, { token: "jwt" })).fetch }), qc, "u1", ((o: never) => new FakeAbly(o)) as never);
    Date.now = () => t0 + 6_000;
    FakeAbly.last.handlers.connected!();
  } finally {
    Date.now = realNow;
  }
  await wait(350);
  expect(n).toBe(1);
});
