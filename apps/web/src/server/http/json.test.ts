import { expect, test } from "bun:test";
import { json, stringify } from "./json";

test("bigint serializes as a decimal string, at any depth", () => {
  expect(stringify({ a: 1234n, b: [{ c: -5n }], d: "x", e: 1 })).toBe(
    '{"a":"1234","b":[{"c":"-5"}],"d":"x","e":1}',
  );
  expect(stringify(100_000_000_000n)).toBe('"100000000000"');
});

test("json() builds a JSON response with status and extra headers", async () => {
  const res = json(
    { amountMinor: 5n },
    { status: 201, headers: { "x-a": "1" } },
  );
  expect(res.status).toBe(201);
  expect(res.headers.get("content-type")).toBe(
    "application/json; charset=utf-8",
  );
  expect(res.headers.get("x-a")).toBe("1");
  expect(await res.json()).toEqual({ amountMinor: "5" });
});
