import { beforeEach, expect, test } from "bun:test";
import { fxIO, getRates, resetFx } from "./fx";

let calls = 0;
const ok = (rates: Record<string, number>) => (async () => { calls++; return Response.json({ result: "success", time_last_update_unix: 1, rates }); }) as unknown as typeof fetch;
beforeEach(() => { calls = 0; resetFx(); });

test("fetches once, then serves the cache", async () => {
  fxIO.fetch = ok({ USD: 1, INR: 85 });
  expect(await getRates()).toEqual({ base: "USD", rates: { USD: 1, INR: 85 }, updatedAt: "1970-01-01T00:00:01.000Z" });
  await getRates();
  expect(calls).toBe(1);
});

test("a failed refresh keeps the last good rates; no rates at all is a 503", async () => {
  fxIO.fetch = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
  await expect(getRates()).rejects.toMatchObject({ status: 503 });
  fxIO.fetch = ok({ USD: 1, EUR: 0.9 });
  await getRates();
  fxIO.fetch = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
  expect((await getRates({ force: true })).rates).toEqual({ USD: 1, EUR: 0.9 });
});

test("audit: while the provider is down, requests don't each wait on it again (retry in a few minutes)", async () => {
  fxIO.fetch = ok({ USD: 1, EUR: 0.9 });
  await getRates();
  let downCalls = 0;
  fxIO.fetch = (async () => { downCalls++; throw new Error("down"); }) as unknown as typeof fetch;
  await getRates({ force: true });
  await getRates();
  await getRates();
  expect(downCalls).toBe(1);
});

test("audit: concurrent cold calls share one fetch; junk rates are dropped", async () => {
  fxIO.fetch = ok({ USD: 1, INR: 85, BAD: 0, NEG: -2, STR: "x" as never, INF: Infinity });
  const [x, y] = await Promise.all([getRates(), getRates()]);
  expect(calls).toBe(1);
  expect(x.rates).toEqual({ USD: 1, INR: 85 });
  expect(y).toBe(x);
});

test("hunt #86: a 'success' reply with empty or junk rates keeps the last good copy", async () => {
  fxIO.fetch = ok({ USD: 1, INR: 85 });
  await getRates();
  fxIO.fetch = ok({ USD: "x", INR: -1 } as never);
  expect((await getRates({ force: true })).rates).toEqual({ USD: 1, INR: 85 });
});
