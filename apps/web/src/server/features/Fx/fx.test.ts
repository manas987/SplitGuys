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
  fxIO.fetch = ok({ USD: 1 });
  await getRates();
  fxIO.fetch = (async () => { throw new Error("down"); }) as unknown as typeof fetch;
  expect((await getRates({ force: true })).rates).toEqual({ USD: 1 });
});
