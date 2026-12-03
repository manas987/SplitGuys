import { describe, expect, test } from "bun:test";
import { SplitError } from "./errors";
import { formatMoney, parseMoney, toDecimalString, toMinor } from "./money";
import { readFileSync } from "node:fs";

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof SplitError ? e.code : "Error";
  }
  return "none";
};

describe("parseMoney", () => {
  test("USD decimals", () => {
    expect(parseMoney("12.34", "USD")).toBe(1234n);
    expect(parseMoney("12", "USD")).toBe(1200n);
    expect(parseMoney("12.3", "USD")).toBe(1230n);
    expect(parseMoney("0", "USD")).toBe(0n);
  });
  test.each(["0.005", "1,000", "-1", "1e3", "", " 1", ".5", "5.", "abc", "1.2.3"])(
    "rejects %p for USD",
    (s) => expect(() => parseMoney(s, "USD")).toThrow(),
  );
  test("JPY has no decimals", () => {
    expect(parseMoney("500", "JPY")).toBe(500n);
    expect(() => parseMoney("5.5", "JPY")).toThrow();
  });
  test("KWD has 3 decimals", () => expect(parseMoney("1.234", "KWD")).toBe(1234n));
  test("unknown currency throws", () => expect(() => parseMoney("1", "XXX")).toThrow());
  test("> 1e11 minor throws AMOUNT_OUT_OF_RANGE; 1e11 ok", () => {
    expect(parseMoney("1000000000", "USD")).toBe(100_000_000_000n);
    expect(code(() => parseMoney("1000000000.01", "USD"))).toBe("AMOUNT_OUT_OF_RANGE");
  });
});

describe("formatMoney", () => {
  test("bigint and string", () => {
    expect(formatMoney(123456n, "USD")).toBe("$1,234.56");
    expect(formatMoney("123456", "USD")).toBe("$1,234.56");
  });
  test("zero, negative, small", () => {
    expect(formatMoney(0n, "USD")).toBe("$0.00");
    expect(formatMoney(-500n, "USD")).toBe("-$5.00");
    expect(formatMoney(5n, "USD")).toBe("$0.05");
    expect(formatMoney("-5", "USD")).toBe("-$0.05");
  });
  test("JPY and KWD", () => {
    expect(formatMoney(1500n, "JPY")).toBe("¥1,500");
    expect(formatMoney(1234567n, "KWD")).toBe("KD 1,234.567");
  });
  test("large grouping", () => expect(formatMoney(100_000_000_000n, "USD")).toBe("$1,000,000,000.00"));
  test("signed option", () => {
    expect(formatMoney(500n, "USD", { signed: true })).toBe("+$5.00");
    expect(formatMoney(-500n, "USD", { signed: true })).toBe("-$5.00");
    expect(formatMoney(0n, "USD", { signed: true })).toBe("$0.00");
  });
  test("bad string throws", () => expect(() => formatMoney("1.5", "USD")).toThrow());
});

describe("toDecimalString", () => {
  test("cases", () => {
    expect(toDecimalString(1234n, "USD")).toBe("12.34");
    expect(toDecimalString(-5n, "USD")).toBe("-0.05");
    expect(toDecimalString(123456789n, "USD")).toBe("1234567.89");
    expect(toDecimalString(1500n, "JPY")).toBe("1500");
    expect(toDecimalString(1n, "KWD")).toBe("0.001");
  });
  test("round-trips with parseMoney", () => {
    for (const m of [0n, 1n, 99n, 100n, 123456n]) expect(parseMoney(toDecimalString(m, "USD"), "USD")).toBe(m);
  });
});

describe("toMinor", () => {
  test("strict integers", () => {
    expect(toMinor("1234")).toBe(1234n);
    expect(toMinor("-500")).toBe(-500n);
  });
  test.each(["1.5", "", "1e3", " 1", "+1", "0x10"])("rejects %p", (s) => expect(() => toMinor(s)).toThrow());
});

test("money.ts uses no division by 100 or Number()", () => {
  const src = readFileSync(new URL("./money.ts", import.meta.url), "utf8");
  expect(src).not.toMatch(/\/\s*100|Number\(|parseFloat|toFixed/);
});
