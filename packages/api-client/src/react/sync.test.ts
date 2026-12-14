import { expect, test } from "bun:test";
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

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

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
