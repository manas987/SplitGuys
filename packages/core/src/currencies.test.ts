import { expect, test } from "bun:test";
import { CURRENCIES, getCurrency, isCurrency } from "./currencies";

test("30 currencies with unique codes", () => {
  expect(CURRENCIES).toHaveLength(30);
  expect(new Set(CURRENCIES.map((c) => c.code)).size).toBe(30);
});
test("unknown code: getCurrency throws, isCurrency false", () => {
  expect(() => getCurrency("XXX")).toThrow();
  expect(isCurrency("XXX")).toBe(false);
  expect(isCurrency("usd")).toBe(false);
  expect(isCurrency("USD")).toBe(true);
});
test("decimals: USD 2, JPY 0, KWD 3", () => {
  expect(getCurrency("USD").decimals).toBe(2);
  expect(getCurrency("JPY").decimals).toBe(0);
  expect(getCurrency("KWD").decimals).toBe(3);
});
